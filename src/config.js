import dotenv from "dotenv";

dotenv.config(
  process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined,
);

export const config = {
  discord: {
    token: process.env.DISCORD_TOKEN,
    clientId: process.env.DISCORD_CLIENT_ID,
    guildId: process.env.DISCORD_GUILD_ID,
    ownerId: process.env.DISCORD_OWNER_ID,
  },
  supabase: {
    url: process.env.SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  },
  lunoloft: {
    baseUrl:
      process.env.LUNOLOFT_BASE_URL ?? "https://lunoloft-api.yingxiong.com",
    devCode: process.env.LUNOLOFT_DEV_CODE ?? "",
    ip: process.env.LUNOLOFT_IP ?? "127.0.0.1",
    lang: process.env.LUNOLOFT_LANG ?? "en",
    model: process.env.LUNOLOFT_MODEL ?? "2509FPN0BC",
    osVersion: process.env.LUNOLOFT_OS_VERSION ?? "Android",
    source: process.env.LUNOLOFT_SOURCE ?? "android",
    version: process.env.LUNOLOFT_VERSION ?? "1.1.1",
    versionCode: process.env.LUNOLOFT_VERSION_CODE ?? "5",
    requestTimeoutMs: 15000,
    tokenRefreshIntervalHours: 12,
    tokenMaxAgeDays: 10,
    regionMeta: {
      asia: { countryCode: "JP", timezone: "UTC+9" },
      america: { countryCode: "US", timezone: "UTC-5" },
      europe: { countryCode: "GB", timezone: "UTC+0" },
    },
  },
  embed: {
    authorName: "Lunoloft - Covert Commission",
    authorIcon:
      "https://raw.githubusercontent.com/be154/Lunoloft-Bot/main/assets/branding/bot-avatar.png",
    authorUrl: "https://discord.gg/WpzkRKFqA6",
    thumbnail:
      "https://raw.githubusercontent.com/be154/Lunoloft-Bot/main/assets/branding/bot-avatar.png",
    footerIcon:
      "https://raw.githubusercontent.com/be154/Lunoloft-Bot/main/assets/branding/bot-avatar.png",
    footerText: "Last Updated",
    color: 16777215,
  },
  webhook: {
    name: process.env.WEBHOOK_NAME || "Lunoloft",
    avatarUrl:
      process.env.WEBHOOK_AVATAR_URL ||
      "https://raw.githubusercontent.com/be154/Lunoloft-Bot/main/assets/branding/bot-avatar.png",
  },
  scheduler: {
    // Wait 35s past the hour (with up to +5s jitter) so upstream commission cache has rotated
    refreshDelaySeconds: 35,
    refreshJitterSeconds: 5,
    staleRetryDelaySeconds: 15,
  },
  notifications: {
    dmIntervalMs: 250,
    dmConcurrency: 5,
    dmMaxRetries: 3,
    maxConsecutiveFailures: 3,
    skipNotificationsOnStartup: true,
  },
  i18n: {
    defaultLocale: "en",
    promptCooldownHours: 24,
  },
};
