import dotenv from "dotenv";

dotenv.config();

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
    devCode:
      process.env.LUNOLOFT_DEV_CODE ?? "24b7e909bdb1d3435b5655a7aa9d145a9",
    ip: process.env.LUNOLOFT_IP ?? "192.168.0.238",
    lang: process.env.LUNOLOFT_LANG ?? "en",
    model: process.env.LUNOLOFT_MODEL ?? "2509FPN0BC",
    osVersion: process.env.LUNOLOFT_OS_VERSION ?? "Android",
    source: process.env.LUNOLOFT_SOURCE ?? "android",
    version: process.env.LUNOLOFT_VERSION ?? "1.1.0",
    versionCode: process.env.LUNOLOFT_VERSION_CODE ?? "4",
    requestTimeoutMs: 15000,
    regionMeta: {
      asia: { countryCode: "JP", timezone: "UTC+9" },
      america: { countryCode: "US", timezone: "UTC-5" },
      europe: { countryCode: "GB", timezone: "UTC+0" },
      sea: { countryCode: "SG", timezone: "UTC+8" },
      hmt: { countryCode: "TW", timezone: "UTC+8" },
    },
  },
  embed: {
    authorName: "Lunoloft - Covert Commission",
    authorIcon: "https://i.postimg.cc/RVV0Sm3G/jiaojiaojiao.png",
    authorUrl: "https://discord.gg/BZdBU5ESRu",
    thumbnail: "https://i.postimg.cc/C5vSBZBS/T-Entrance-Walnut.png",
    footerIcon: "https://i.postimg.cc/RVV0Sm3G/jiaojiaojiao.png",
    footerText: "Last Updated",
    color: 16777215,
  },
  webhook: {
    name: process.env.WEBHOOK_NAME,
    avatarUrl: process.env.WEBHOOK_AVATAR_URL,
  },
  scheduler: {
    refreshJitterMinSeconds: 10,
    refreshJitterMaxSeconds: 20,
  },
  notifications: {
    dmIntervalMs: 250,
    dmConcurrency: 5,
    dmMaxRetries: 3,
    skipNotificationsOnStartup: true,
  },
  i18n: {
    defaultLocale: "en",
    promptCooldownHours: 24,
  },
};
