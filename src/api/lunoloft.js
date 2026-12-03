import crypto from "node:crypto";
import fetch from "node-fetch";
import { config } from "../config.js";
import { normalizeRegionKey } from "../regions.js";

const CATEGORY_LABELS = ["Character", "Weapon", "Demon Wedge"];
const RSA_PUBLIC_KEY_B64 =
  "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDGpdbezK+eknQZQzPOjp8mr/dP+QHwk8CRkQh6C6qFnfLH3tiyl0pnt3dePuFDnM1PUXGhCkQ157ePJCQgkDU2+mimDmXh0oLFn9zuWSp+U8uLSLX3t3PpJ8TmNCROfUDWvzdbnShqg7JfDmnrOJz49qd234W84nrfTHbzdqeigQIDAQAB";
const DNA_GAME_ID = "268";
const OVERSEAS_PRODUCT_CODE = "459";
const OVERSEAS_PRODUCT_KEY = "la3nh98r46032fn90tzl";
const OVERSEAS_GAME_ID = "159";
const OVERSEAS_PROJECT_ID = "10456";

export class LunoloftAuthError extends Error {
  constructor(message, { code = null, status = null } = {}) {
    super(message);
    this.name = "LunoloftAuthError";
    this.code = code;
    this.status = status;
  }
}

export function isAuthFailure(status, payload) {
  if (status === 401 || status === 403) return true;
  const code = Number(payload?.code);
  if (code === 220 || code === 401) return true;
  const msg = String(payload?.msg ?? "");
  return /identity verification|unauthorized|unauthenticated|invalid token|token.*expir|失效|过期|未登录|重新登录|请登录/i.test(
    msg,
  );
}

function getRegionMeta(region) {
  const normalized = normalizeRegionKey(region) ?? "asia";
  return config.lunoloft.regionMeta[normalized] || config.lunoloft.regionMeta.asia;
}

function randomAlphaNum(length = 16) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function randomHex(length = 16) {
  return crypto.randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
}

export function generateDeviceCode() {
  return `2${randomHex(32)}`;
}

const FALLBACK_DEV_CODE = generateDeviceCode();

function swapPairs(text, positions) {
  const chars = text.split("");
  for (let i = 1; i < positions.length; i += 2) {
    const p1 = positions[i - 1];
    const p2 = positions[i];
    if (p1 >= 0 && p1 < chars.length && p2 >= 0 && p2 < chars.length) {
      [chars[p1], chars[p2]] = [chars[p2], chars[p1]];
    }
  }
  return chars.join("");
}

function md5Upper(text) {
  return crypto.createHash("md5").update(text, "utf8").digest("hex").toUpperCase();
}

function md5HexLower(text) {
  return crypto.createHash("md5").update(text, "utf8").digest("hex").toLowerCase();
}

function xorEncode(text, key) {
  const tb = Buffer.from(text, "utf8");
  const kb = Buffer.from(key, "utf8");
  const out = [];
  for (let i = 0; i < tb.length; i++) {
    out.push(`@${(tb[i] & 255) + (kb[i % kb.length] & 255)}`);
  }
  return out.join("");
}

function rsaEncryptBase64(text, publicKeyB64 = RSA_PUBLIC_KEY_B64) {
  const lines = publicKeyB64.match(/.{1,64}/g) ?? [publicKeyB64];
  const pem = `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
  const encrypted = crypto.publicEncrypt(
    { key: pem, padding: crypto.constants.RSA_PKCS1_PADDING },
    Buffer.from(text, "utf8"),
  );
  return encrypted.toString("base64");
}

function buildGlobalSignature(data = {}) {
  const ts = Date.now();
  const signData = { ...data, timestamp: ts, token: "" };
  const sec = randomAlphaNum(16);
  const pairs = Object.keys(signData)
    .sort()
    .filter((k) => signData[k] !== null && signData[k] !== undefined && signData[k] !== "")
    .map((k) => `${k}=${signData[k]}`);
  const sig = swapPairs(md5Upper(`${pairs.join("&")}&${sec}`), [1, 13, 5, 17, 7, 23]);
  return {
    s: xorEncode(sig, sec),
    t: ts,
    k: sec,
    ek: rsaEncryptBase64(sec),
  };
}

function buildHeaders(region, token, devCode, extraHeaders = {}) {
  const meta = getRegionMeta(region);
  return {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "okhttp/5.3.2",
    "Accept-Encoding": "gzip",
    "log-header": "I am the log request header.",
    countrycode: meta.countryCode,
    devCode: devCode || config.lunoloft.devCode || FALLBACK_DEV_CODE,
    devcode: devCode || config.lunoloft.devCode || FALLBACK_DEV_CODE,
    ip: config.lunoloft.ip,
    lang: config.lunoloft.lang,
    model: config.lunoloft.model,
    osversion: config.lunoloft.osVersion,
    source: config.lunoloft.source,
    timezone: meta.timezone,
    ...(token ? { token } : {}),
    version: config.lunoloft.version,
    versioncode: config.lunoloft.versionCode,
    ...extraHeaders,
  };
}

async function postLunoloft(endpoint, { region = "asia", token = "", devCode = "", bodyObj = {}, sign = false } = {}) {
  const url = `${config.lunoloft.baseUrl.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
  const payloadObj = { ...bodyObj };
  const extraHeaders = {};

  if (sign) {
    const sig = buildGlobalSignature(payloadObj);
    payloadObj.sign = sig.s;
    payloadObj.timestamp = String(sig.t);
    extraHeaders.rk = sig.k;
    extraHeaders.key = sig.ek;
  }

  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(payloadObj)) {
    if (v !== undefined && v !== null) {
      body.append(k, String(v));
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.lunoloft.requestTimeoutMs,
  );

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: buildHeaders(region, token, devCode, extraHeaders),
      body,
      signal: controller.signal,
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (isAuthFailure(response.status, payload)) {
      throw new LunoloftAuthError(
        payload?.msg || `Lunoloft auth failed (HTTP ${response.status})`,
        { code: payload?.code ?? null, status: response.status },
      );
    }

    if (!response.ok) {
      throw new Error(`Lunoloft API returned ${response.status}`);
    }

    if (!payload || payload.success !== true) {
      const message = payload?.msg ? payload.msg : "unknown error";
      throw new Error(message);
    }

    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchCommissions(region, token, devCode) {
  const payload = await postLunoloft("role/defaultRoleForTool", {
    region,
    token,
    devCode,
    bodyObj: { otherUserId: "", type: "1" },
  });
  const data = payload?.data;
  if (
    !data ||
    (typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 0)
  ) {
    throw new LunoloftAuthError("Empty role payload (token may be expired)", {
      code: payload?.code ?? null,
    });
  }
  const instances = data.instanceInfo;
  if (!Array.isArray(instances)) {
    throw new Error("Missing instanceInfo from Lunoloft payload");
  }
  return instances;
}

export async function checkLoginStatus(region, token, devCode) {
  if (!token) return false;
  try {
    await postLunoloft("user/login/log", {
      region,
      token,
      devCode,
      bodyObj: {},
    });
    return true;
  } catch (error) {
    if (error instanceof LunoloftAuthError) {
      return false;
    }
    throw error;
  }
}

export async function refreshAccessToken({ region = "asia", token = "", refreshToken, devCode = "" }) {
  if (!refreshToken) {
    throw new Error("Missing refreshToken");
  }
  const payload = await postLunoloft("user/refreshToken", {
    region,
    token,
    devCode,
    bodyObj: { refreshToken },
    sign: true,
  });
  const newToken = payload?.data?.token;
  if (!newToken) {
    throw new Error("Missing token in refreshToken response");
  }
  return {
    token: newToken,
    refreshToken: payload?.data?.refreshToken || refreshToken,
  };
}

export function decodeTokenMetadata(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return {
      createdAt: typeof payload.created === "number" ? payload.created : null,
      expAt: typeof payload.exp === "number" ? payload.exp * 1000 : null,
      userId: payload.userId ? String(payload.userId) : null,
    };
  } catch {
    return null;
  }
}

function buildOverseasSdkParams(customParams) {
  const uuid = () => crypto.randomUUID();
  const baseParams = {
    gid: OVERSEAS_GAME_ID,
    osh: "1280",
    gaid: uuid(),
    nt: "1",
    dn: uuid(),
    imsi: "",
    osw: "720",
    apiVersion: "1",
    osVersion: "9",
    gfsid: randomHex(16),
    deviceMode: "NX627J",
    plat: "0",
    lang: "zh_CN",
    vc: "5",
    svc: "50008",
    af_version: "",
    ov: "9",
    svn: "5.0.0.08",
    afid: "",
    oriDev: "0",
    tsid: randomHex(32),
    tusid: "0",
    tcsid: "0",
    vn: "1.1.1",
    imei: "",
    upv: "0",
    pk: "com.herodna.oversea",
    projectId: OVERSEAS_PROJECT_ID,
    tdn: uuid(),
  };

  const allParams = { ...baseParams, ...customParams };
  let data = Buffer.from(JSON.stringify(allParams), "utf8").toString("base64url");
  if (data.length > 51) {
    const chars = data.split("");
    for (const [i, j] of [[1, 33], [10, 42], [18, 50], [19, 51]]) {
      if (i < chars.length && j < chars.length) {
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
    }
    data = chars.join("");
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const signString = `data=${data}&pcode=${OVERSEAS_PRODUCT_CODE}&timestamp=${timestamp}&${OVERSEAS_PRODUCT_KEY}`;
  const sign = md5HexLower(signString);

  return new URLSearchParams({
    pcode: OVERSEAS_PRODUCT_CODE,
    data,
    sign,
    timestamp,
  }).toString();
}

export async function sendEmailVerifyCode(email) {
  const qs = buildOverseasSdkParams({
    emailType: "updateCode",
    email,
    accessToken: "",
  });
  const res = await fetch(`https://hgsdkeu.herogame.com/hgsrv/v1/email/sendVerifyCode?${qs}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  return await res.json();
}

export async function verifyEmailCodeAndLogin(email, code, { region = "asia", devCode = generateDeviceCode() } = {}) {
  const qs = buildOverseasSdkParams({
    email,
    code,
    emailWithPwd: "0",
    accessToken: "",
  });
  const sdkRes = await fetch(`https://hgsdkeu.herogame.com/hgsrv/v2/email/login?${qs}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "",
  });
  const sdkPayload = await sdkRes.json();
  if (!sdkPayload || Number(sdkPayload.code) !== 0 || !sdkPayload.accessToken) {
    throw new Error(sdkPayload?.msg || `Overseas email login failed (code=${sdkPayload?.code ?? "?"})`);
  }

  const pwdHash = `${Buffer.from(md5HexLower(code), "utf8").toString("base64")}\n`;
  const loginPayload = await postLunoloft("user/login", {
    region,
    devCode,
    bodyObj: {
      devCode,
      loginType: "1",
      email,
      pwd: pwdHash,
      cUid: sdkPayload.suid ?? "",
      gameList: DNA_GAME_ID,
      accessToken: sdkPayload.accessToken,
    },
    sign: true,
  });

  const data = loginPayload?.data;
  if (!data?.token) {
    throw new Error("Lunoloft user/login did not return token");
  }
  return {
    token: data.token,
    refreshToken: data.refreshToken ?? "",
    devCode,
    uid: data.userId ? String(data.userId) : "",
    userName: data.userName ?? "",
    updatedAt: Date.now(),
  };
}

export function summarizeCommissions(instances) {
  return CATEGORY_LABELS.map((label, index) => {
    const chunk = instances?.[index];
    const missions = Array.isArray(chunk?.instances)
      ? chunk.instances
          .map((mission) => mission?.name)
          .filter((name) => Boolean(name))
      : [];
    return { label, missions };
  });
}

export function normalizeMissionName(name) {
  return (name || "")
    .trim()
    .replace(/\s*∞$/, "")
    .toLowerCase();
}
