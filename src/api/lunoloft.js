import fetch from "node-fetch";
import { config } from "../config.js";

const CATEGORY_LABELS = ["Character", "Weapon", "Demon Wedge"];

function getRegionMeta(region) {
  return (
    config.lunoloft.regionMeta[region] ||
    config.lunoloft.regionMeta.asia
  );
}

function buildHeaders(region, token) {
  const meta = getRegionMeta(region);
  return {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "okhttp/5.3.2",
    "Accept-Encoding": "gzip",
    "log-header": "I am the log request header.",
    countrycode: meta.countryCode,
    devcode: config.lunoloft.devCode,
    ip: config.lunoloft.ip,
    lang: config.lunoloft.lang,
    model: config.lunoloft.model,
    osversion: config.lunoloft.osVersion,
    source: config.lunoloft.source,
    timezone: meta.timezone,
    token,
    version: config.lunoloft.version,
    versioncode: config.lunoloft.versionCode,
  };
}

export async function fetchCommissions(region, token) {
  const url = `${config.lunoloft.baseUrl}/role/defaultRoleForTool`;
  const body = new URLSearchParams({ otherUserId: "", type: "1" });
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.lunoloft.requestTimeoutMs
  );

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: buildHeaders(region, token),
      body,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Lunoloft API returned ${response.status}`);
    }
    const payload = await response.json();
    if (!payload || payload.success !== true) {
      const message = payload && payload.msg ? payload.msg : "unknown error";
      throw new Error(message);
    }
    const instances = payload?.data?.instanceInfo;
    if (!Array.isArray(instances)) {
      throw new Error("Missing instanceInfo from Lunoloft payload");
    }
    return instances;
  } finally {
    clearTimeout(timeout);
  }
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
