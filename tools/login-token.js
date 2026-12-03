import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  generateDeviceCode,
  sendEmailVerifyCode,
  verifyEmailCodeAndLogin,
} from "../src/api/lunoloft.js";
import { ACTIVE_REGIONS } from "../src/regions.js";
import { readJson, writeJson } from "../src/storage/jsonStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tokensPath = path.resolve(__dirname, "..", "data", "region-tokens.json");

const rl = readline.createInterface({ input, output });

try {
  console.log(`Available regions: ${ACTIVE_REGIONS.join(", ")}`);
  const region = (await rl.question("Region (asia / america / europe): "))
    .trim()
    .toLowerCase();
  if (!ACTIVE_REGIONS.includes(region)) {
    throw new Error(`Unsupported region: ${region}`);
  }

  const email = (await rl.question("Lunoloft account email: ")).trim();
  if (!email) throw new Error("Email is required.");

  console.log("Sending verification code...");
  const smsRes = await sendEmailVerifyCode(email);
  if (Number(smsRes?.code) !== 0) {
    throw new Error(
      `Failed to send verification code: ${smsRes?.msg ?? JSON.stringify(smsRes)}`,
    );
  }
  console.log("Verification code sent! Check your email.");

  const code = (await rl.question("Verification code: ")).trim();
  if (!code) throw new Error("Verification code is required.");

  const existing = await readJson(tokensPath, {});
  const prevEntry =
    existing[region] && typeof existing[region] === "object"
      ? existing[region]
      : {};
  const devCode = prevEntry.devCode || generateDeviceCode();

  const authResult = await verifyEmailCodeAndLogin(email, code, {
    region,
    devCode,
  });

  existing[region] = {
    token: authResult.token,
    refreshToken: authResult.refreshToken,
    devCode: authResult.devCode,
    uid: authResult.uid,
    updatedAt: authResult.updatedAt,
  };
  delete existing.hmt;
  delete existing.sea;

  await writeJson(tokensPath, existing);
  console.log(
    `Saved token + refreshToken for "${region}" (uid=${authResult.uid}, user=${authResult.userName || "?"}) to ${tokensPath}.`,
  );
  if (!authResult.refreshToken) {
    console.warn("Warning: response did not include refreshToken.");
  }
} finally {
  rl.close();
}
