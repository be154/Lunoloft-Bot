import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  ChannelType,
  PermissionFlagsBits,
  WebhookClient,
} from "discord.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { config } from "./config.js";
import { ACTIVE_REGIONS, normalizeRegionKey } from "./regions.js";
import {
  computeNextHourlyDelayMs,
  findStaleRegions,
} from "./scheduler.js";
import {
  getGuildConfigs,
  setGuildChannel as dbSetGuildChannel,
  setGuildMessage as dbSetGuildMessage,
  addSubscription as dbAddSubscription,
  listSubscriptions as dbListSubscriptions,
  removeSubscription as dbRemoveSubscription,
  getAllSubscriptions,
  listSubscriptionsForUser as dbListSubscriptionsForUser,
  removeSubscriptionForUser as dbRemoveSubscriptionForUser,
  updateSubscriptionDelivery,
  deleteSubscriptionsByIds,
  getEffectiveFailCount,
  setUserLanguage as dbSetUserLanguage,
  getUserLanguage as dbGetUserLanguage,
} from "./storage/supabase.js";
import { readJson, writeJson } from "./storage/jsonStore.js";
import {
  LunoloftAuthError,
  checkLoginStatus,
  decodeTokenMetadata,
  fetchCommissions,
  refreshAccessToken,
  summarizeCommissions,
} from "./api/lunoloft.js";
import { buildCommissionEmbed } from "./embeds/commissionEmbed.js";
import { dnaCommand, handleDnaCommand } from "./commands/dna.js";
import {
  computeDeliveryActions,
  findMatchingSubscriptions,
} from "./notifications.js";
import {
  buildNotificationPingEmbed,
  buildNotificationContentLine,
} from "./embeds/notificationPingEmbed.js";
import { DmQueue } from "./notifications/dmQueue.js";
import { initLogger, registerProcessHandlers } from "./logging/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = process.env.DATA_DIR
  ? path.resolve(rootDir, process.env.DATA_DIR)
  : path.resolve(rootDir, "data");
const tokensPath = path.resolve(dataDir, "region-tokens.json");
const webhooksPath = path.resolve(dataDir, "channel-webhooks.json");

console.log("[Boot] Starting Lunoloft Bot...");

if (!config.discord.token || !config.discord.clientId) {
  console.error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required.");
  process.exit(1);
}
if (!config.supabase.url || !config.supabase.serviceRoleKey) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}

const logger = await initLogger(rootDir);
registerProcessHandlers(logger);
const consoleLog = console.log.bind(console);
const consoleWarn = console.warn.bind(console);
const consoleError = console.error.bind(console);
console.log = (...args) => {
  void logger.info(...args);
  consoleLog(...args);
};
console.warn = (...args) => {
  void logger.warn(...args);
  consoleWarn(...args);
};
console.error = (...args) => {
  void logger.error(...args);
  consoleError(...args);
};

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

client.on("error", (error) => {
  console.error("[Discord] Client error:", error);
});

client.on("warn", (warning) => {
  console.warn("[Discord] Client warning:", warning);
});

client.on("shardReady", (id) => {
  console.log(`[Discord] Shard ${id} ready`);
});

client.on("shardDisconnect", (event, id) => {
  console.warn(
    `[Discord] Shard ${id} disconnected: code=${event?.code ?? "?"} reason=${event?.reason ?? "?"}`,
  );
});

client.on("shardError", (error, id) => {
  console.error(`[Discord] Shard ${id} error:`, error);
});

client.on("shardReconnecting", (id) => {
  console.warn(`[Discord] Shard ${id} reconnecting...`);
});

const dmQueue = new DmQueue(client, {
  intervalMs: config.notifications.dmIntervalMs,
  concurrency: config.notifications.dmConcurrency,
  maxRetries: config.notifications.dmMaxRetries,
});
const languagePromptedAt = new Map();
const embedWarnedChannels = new Set();
const tokenAlertSentAt = new Map();
const refreshPromises = new Map();

let regionTokens = {};
let channelWebhooks = {};
let webhookWriteChain = Promise.resolve();
let tokenWriteChain = Promise.resolve();
let suppressTokenWatchUntil = 0;

let lastRegionSummaries = null;
let lastRegionFetchedAt = 0;
let previousScheduledSummaries = null;
let updateQueueChain = Promise.resolve();
let hourlyTimer = null;
let tokenMaintenanceTimer = null;

/** Race a promise against a timeout. Rejects with 'Timed out' on expiry. */
function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Timed out")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run async tasks with a sliding-window concurrency limit.
 */
async function pooled(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (error) {
        results[i] = { status: "rejected", reason: error };
      }
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

function normalizeTokenEntry(value) {
  if (typeof value === "string") {
    const token = value.trim();
    if (!token) return null;
    const meta = decodeTokenMetadata(token);
    return {
      token,
      refreshToken: "",
      devCode: "",
      uid: meta?.userId ?? "",
      updatedAt: meta?.createdAt ?? null,
    };
  }
  if (value && typeof value === "object" && typeof value.token === "string") {
    const token = value.token.trim();
    if (!token && !value.refreshToken) return null;
    const meta = decodeTokenMetadata(token);
    return {
      token,
      refreshToken: typeof value.refreshToken === "string" ? value.refreshToken.trim() : "",
      devCode: typeof value.devCode === "string" ? value.devCode.trim() : "",
      uid: value.uid ? String(value.uid) : (meta?.userId ?? ""),
      updatedAt:
        typeof value.updatedAt === "number"
          ? value.updatedAt
          : (meta?.createdAt ?? null),
    };
  }
  return null;
}

async function loadTokens() {
  const raw = await readJson(tokensPath, {});
  const next = {};
  for (const region of ACTIVE_REGIONS) {
    const normalized = normalizeTokenEntry(raw?.[region]);
    if (normalized) {
      next[region] = normalized;
    }
  }
  regionTokens = next;
}

function saveTokens() {
  tokenWriteChain = tokenWriteChain
    .then(async () => {
      suppressTokenWatchUntil = Date.now() + 2500;
      await writeJson(tokensPath, regionTokens);
    })
    .catch((error) => {
      console.error("[Tokens] Failed to save region-tokens.json:", error);
    });
  return tokenWriteChain;
}

async function notifyOwnerTokenIssue(region, reason) {
  const ownerId = config.discord.ownerId;
  if (!ownerId || !client.isReady()) return;
  const now = Date.now();
  const last = tokenAlertSentAt.get(region) ?? 0;
  if (now - last < 24 * 60 * 60 * 1000) return;
  tokenAlertSentAt.set(region, now);
  try {
    const owner = await client.users.fetch(ownerId);
    await owner.send(
      `[Lunoloft Bot] Token alert for region **${region.toUpperCase()}**: ${reason}\n` +
        "Run `pnpm run token:login` to capture a fresh token + refreshToken.",
    );
  } catch (error) {
    console.warn("[Tokens] Failed to DM owner:", error?.message ?? error);
  }
}

async function refreshRegionToken(region) {
  if (refreshPromises.has(region)) {
    return refreshPromises.get(region);
  }
  const task = (async () => {
    const entry = regionTokens[region];
    if (!entry?.refreshToken) {
      return { ok: false, reason: "missing_refresh_token" };
    }
    try {
      const renewed = await refreshAccessToken({
        region,
        token: entry.token,
        refreshToken: entry.refreshToken,
        devCode: entry.devCode,
      });
      const meta = decodeTokenMetadata(renewed.token);
      regionTokens[region] = {
        ...entry,
        token: renewed.token,
        refreshToken: renewed.refreshToken || entry.refreshToken,
        uid: meta?.userId ?? entry.uid ?? "",
        updatedAt: Date.now(),
      };
      await saveTokens();
      tokenAlertSentAt.delete(region);
      console.log(`[Tokens] Auto-refreshed token for region=${region}`);
      return { ok: true };
    } catch (error) {
      const msg = error?.message ?? String(error);
      console.error(`[Tokens] Failed to refresh region=${region}: ${msg}`);
      await notifyOwnerTokenIssue(region, `auto-refresh failed (${msg})`);
      return { ok: false, reason: msg };
    } finally {
      refreshPromises.delete(region);
    }
  })();
  refreshPromises.set(region, task);
  return task;
}

async function refreshExpiringTokens() {
  const maxAgeMs = config.lunoloft.tokenMaxAgeDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  for (const region of ACTIVE_REGIONS) {
    const entry = regionTokens[region];
    if (!entry?.token) continue;
    const meta = decodeTokenMetadata(entry.token);
    const createdAt = meta?.createdAt ?? entry.updatedAt ?? 0;
    const needsAgeRefresh = !createdAt || now - createdAt >= maxAgeMs;

    let valid = true;
    try {
      valid = await checkLoginStatus(region, entry.token, entry.devCode);
    } catch {
      // Network/transient failure: rely on age check instead of forcing refresh
      valid = true;
    }

    if (!valid || needsAgeRefresh) {
      if (entry.refreshToken) {
        await refreshRegionToken(region);
      } else if (!valid) {
        await notifyOwnerTokenIssue(
          region,
          "Token failed login/log check and has no refreshToken configured",
        );
      }
    }
  }
}

function getTokenStatusReport() {
  const now = Date.now();
  return ACTIVE_REGIONS.map((region) => {
    const entry = regionTokens[region];
    if (!entry?.token) {
      return {
        region,
        hasToken: false,
        hasRefreshToken: Boolean(entry?.refreshToken),
        createdAt: null,
        ageDays: null,
      };
    }
    const meta = decodeTokenMetadata(entry.token);
    const createdAt = meta?.createdAt ?? entry.updatedAt ?? null;
    const ageDays = createdAt
      ? ((now - createdAt) / (24 * 60 * 60 * 1000)).toFixed(1)
      : null;
    return {
      region,
      hasToken: true,
      hasRefreshToken: Boolean(entry.refreshToken),
      createdAt,
      ageDays,
    };
  });
}

async function loadWebhooks() {
  channelWebhooks = await readJson(webhooksPath, {});
}

function saveWebhooks() {
  const snapshot = { ...channelWebhooks };
  webhookWriteChain = webhookWriteChain
    .then(() => writeJson(webhooksPath, snapshot))
    .catch((error) => {
      console.error("[Embeds] Failed to save channel-webhooks.json:", error);
    });
  return webhookWriteChain;
}

function getWebhookConfig(channelId) {
  return channelWebhooks[channelId] ?? null;
}

async function syncWebhookAvatarIfNeeded(channelId, wc, entry, desiredName, desiredAvatar) {
  if (!desiredAvatar || entry?.avatarSynced === desiredAvatar) {
    return entry?.avatarSynced ?? null;
  }
  try {
    await wc.edit({ name: desiredName, avatar: desiredAvatar });
    return desiredAvatar;
  } catch {
    return entry?.avatarSynced ?? null;
  }
}

async function ensureChannelWebhook(channel) {
  const desiredName = config.webhook?.name ?? client.user?.username ?? "Lunoloft";
  const desiredAvatar =
    config.webhook?.avatarUrl ?? client.user?.displayAvatarURL() ?? null;
  const existing = getWebhookConfig(channel.id);
  if (existing?.id && existing?.token) {
    const wc = new WebhookClient({ id: existing.id, token: existing.token });
    const synced = await syncWebhookAvatarIfNeeded(
      channel.id,
      wc,
      existing,
      desiredName,
      desiredAvatar,
    );
    if (synced && synced !== existing.avatarSynced) {
      channelWebhooks[channel.id] = { ...existing, avatarSynced: synced };
      await saveWebhooks();
    }
    return {
      client: wc,
      status: "ready",
    };
  }

  const botMember =
    channel.guild?.members?.me ??
    (client.user?.id ? channel.guild?.members?.resolve(client.user.id) : null);
  const permissions = channel.permissionsFor(botMember);
  if (!permissions || !permissions.has(PermissionFlagsBits.ManageWebhooks)) {
    return { client: null, status: "missing_perms" };
  }

  try {
    const webhooks = await channel.fetchWebhooks();
    const ourWebhooks = webhooks.filter(
      (wh) => wh.owner?.id === client.user?.id && wh.token,
    );
    if (ourWebhooks.size > 0) {
      const sorted = [...ourWebhooks.values()].sort(
        (a, b) => (a.createdTimestamp ?? 0) - (b.createdTimestamp ?? 0),
      );
      const ours = sorted[0];
      const wc = new WebhookClient({ id: ours.id, token: ours.token });
      const avatarSynced = await syncWebhookAvatarIfNeeded(
        channel.id,
        wc,
        existing,
        desiredName,
        desiredAvatar,
      );
      channelWebhooks[channel.id] = {
        id: ours.id,
        token: ours.token,
        ...(avatarSynced ? { avatarSynced } : {}),
      };
      await saveWebhooks();
      console.log(
        `[Embeds] Reclaimed existing webhook for channel=${channel.id}`,
      );

      for (const dupe of sorted.slice(1)) {
        dupe.delete("Duplicate bot webhook cleanup").catch(() => {});
      }

      return {
        client: wc,
        status: "reclaimed",
      };
    }
  } catch {
    // Fall through to create
  }

  const webhook = await channel.createWebhook({
    name: desiredName,
    avatar: desiredAvatar,
  });
  channelWebhooks[channel.id] = {
    id: webhook.id,
    token: webhook.token,
    ...(desiredAvatar ? { avatarSynced: desiredAvatar } : {}),
  };
  await saveWebhooks();
  return {
    client: new WebhookClient({ id: webhook.id, token: webhook.token }),
    status: "created",
  };
}

async function setGuildChannel(
  guildId,
  channelId,
  displayLocale,
  regionFilter,
) {
  await dbSetGuildChannel(
    guildId,
    channelId,
    displayLocale,
    normalizeRegionKey(regionFilter),
  );
}

async function setGuildMessage(
  guildId,
  channelId,
  messageId,
  displayLocale,
  regionFilter,
) {
  await dbSetGuildMessage(
    guildId,
    channelId,
    messageId,
    displayLocale,
    normalizeRegionKey(regionFilter),
  );
}

async function addSubscription({
  guildId,
  userId,
  region,
  categories,
  missions,
  delivery,
}) {
  return await dbAddSubscription({
    guildId,
    userId,
    region: normalizeRegionKey(region) ?? region,
    categories,
    missions,
    delivery,
  });
}

async function listSubscriptions(guildId, userId) {
  return await dbListSubscriptions(guildId, userId);
}

async function listSubscriptionsForUser(userId) {
  return await dbListSubscriptionsForUser(userId);
}

async function removeSubscription(guildId, userId, id) {
  return await dbRemoveSubscription(guildId, userId, id);
}

async function removeSubscriptionForUser(userId, id) {
  return await dbRemoveSubscriptionForUser(userId, id);
}

async function fetchRegionWithRefresh(region) {
  const entry = regionTokens[region];
  if (!entry?.token) {
    return { error: "Token missing" };
  }
  try {
    const instances = await fetchCommissions(region, entry.token, entry.devCode);
    return { summary: summarizeCommissions(instances) };
  } catch (error) {
    if (error instanceof LunoloftAuthError) {
      if (entry.refreshToken) {
        const refreshed = await refreshRegionToken(region);
        if (refreshed.ok) {
          try {
            const updatedEntry = regionTokens[region];
            const instances = await fetchCommissions(
              region,
              updatedEntry.token,
              updatedEntry.devCode,
            );
            return { summary: summarizeCommissions(instances) };
          } catch (retryError) {
            return { error: retryError?.message ?? "Fetch failed after refresh" };
          }
        }
      } else {
        await notifyOwnerTokenIssue(
          region,
          `${error.message} (no refreshToken configured)`,
        );
      }
    }
    return {
      error: error?.message ? error.message : "Fetch failed",
    };
  }
}

async function fetchAllRegions(targetRegions = ACTIVE_REGIONS) {
  const entries = await Promise.all(
    targetRegions.map(async (region) => [
      region,
      await fetchRegionWithRefresh(region),
    ]),
  );
  const results = Object.fromEntries(entries);
  if (targetRegions.length === ACTIVE_REGIONS.length) {
    lastRegionSummaries = results;
    lastRegionFetchedAt = Date.now();
  }
  return results;
}

async function getCachedOrFetchRegions({ maxAgeMs = 60_000 } = {}) {
  if (lastRegionSummaries && Date.now() - lastRegionFetchedAt < maxAgeMs) {
    return lastRegionSummaries;
  }
  return await fetchAllRegions();
}

async function refreshAndBuildEmbed(locale, regionFilter = null) {
  const regionSummaries = await getCachedOrFetchRegions({ maxAgeMs: 15_000 });
  return buildCommissionEmbed(
    regionSummaries,
    new Date(),
    locale,
    normalizeRegionKey(regionFilter),
  );
}

async function buildCommissionsEmbedForCommand(locale, regionFilter = null) {
  const regionSummaries = await getCachedOrFetchRegions({ maxAgeMs: 60_000 });
  return buildCommissionEmbed(
    regionSummaries,
    new Date(lastRegionFetchedAt || Date.now()),
    locale,
    normalizeRegionKey(regionFilter),
  );
}

async function checkChannelAccess(channel) {
  if (
    !channel ||
    !(
      channel.type === ChannelType.GuildText ||
      channel.type === ChannelType.GuildAnnouncement
    )
  ) {
    return { ok: false, reason: "channel_not_found" };
  }
  const botMember =
    channel.guild?.members?.me ??
    (client.user?.id ? channel.guild?.members?.resolve(client.user.id) : null);
  const permissions = channel.permissionsFor(botMember);
  if (
    !permissions ||
    !permissions.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
    ])
  ) {
    return { ok: false, reason: "missing_perms" };
  }
  return { ok: true };
}

async function postOrUpdateEmbed(guildId, channelId, embed, existingMessageId) {
  return withTimeout(
    _postOrUpdateEmbed(guildId, channelId, embed, existingMessageId),
    15_000,
  ).catch((error) => {
    if (!embedWarnedChannels.has(channelId)) {
      console.warn(
        `[Embeds] Skipped: guild=${guildId} channel=${channelId} error=${error?.message ?? error}`,
      );
      embedWarnedChannels.add(channelId);
    }
    const reason =
      error?.message === "Timed out"
        ? "timed_out"
        : `error:${error?.message ?? "unknown"}`;
    return { message: null, reason };
  });
}

async function _postOrUpdateEmbed(
  guildId,
  channelId,
  embed,
  existingMessageId,
) {
  let channel = client.channels.cache.get(channelId);
  if (!channel) {
    channel = await client.channels.fetch(channelId).catch(() => null);
  }
  const access = await checkChannelAccess(channel);
  if (!access.ok) {
    return {
      message: null,
      webhookStatus: access.reason === "missing_perms" ? "missing_perms" : "skipped",
      reason: access.reason,
    };
  }

  const webhookInfo = await ensureChannelWebhook(channel).catch(() => {
    return { client: null, status: "error" };
  });

  if (webhookInfo.client) {
    if (existingMessageId) {
      try {
        const edited = await webhookInfo.client.editMessage(existingMessageId, {
          embeds: [embed],
          allowedMentions: { parse: [] },
        });
        return { message: edited, webhookStatus: webhookInfo.status };
      } catch (error) {
        if (error?.code === 10015 || error?.code === 50027) {
          delete channelWebhooks[channelId];
          await saveWebhooks();
        }
        if (error?.code !== 10008 && error?.code !== 10003) {
          return {
            message: null,
            webhookStatus: "edit_failed",
            reason: `webhook_edit:${error?.code ?? error?.message ?? "unknown"}`,
          };
        }
        console.log(
          `[Embeds] Stale message_id for guild=${guildId}, sending new message`,
        );
      }
    }

    try {
      const sent = await webhookInfo.client.send({
        ...(config.webhook?.name ? { username: config.webhook.name } : {}),
        ...(config.webhook?.avatarUrl ? { avatarURL: config.webhook.avatarUrl } : {}),
        embeds: [embed],
        allowedMentions: { parse: [] },
      });
      return { message: sent, webhookStatus: webhookInfo.status };
    } catch (error) {
      if (error?.code === 10015 || error?.code === 50027) {
        delete channelWebhooks[channelId];
        await saveWebhooks();
      }
      return {
        message: null,
        webhookStatus: "send_failed",
        reason: `webhook_send:${error?.code ?? error?.message ?? "unknown"}`,
      };
    }
  }

  if (existingMessageId) {
    try {
      const message = await channel.messages.fetch(existingMessageId);
      await message.edit({ embeds: [embed] });
      return { message, webhookStatus: webhookInfo.status };
    } catch {
      console.log(
        `[Embeds] Bot edit failed for guild=${guildId}, sending new message`,
      );
    }
  }

  try {
    const sent = await channel.send({ embeds: [embed] });
    return { message: sent, webhookStatus: webhookInfo.status };
  } catch {
    return {
      message: null,
      webhookStatus: "send_failed",
      reason: "bot_send_failed",
    };
  }
}

function shouldSendNotifications(options = {}) {
  if (options.skipNotifications) return false;
  if (
    options.source === "startup" &&
    config.notifications.skipNotificationsOnStartup
  ) {
    return false;
  }
  return true;
}

function runSerializedUpdate(fn) {
  const next = updateQueueChain.then(fn, fn);
  updateQueueChain = next.catch(() => {});
  return next;
}

async function updateAllEmbeds(options = {}) {
  return runSerializedUpdate(async () => {
    let regionSummaries = await fetchAllRegions();

    if (options.source === "scheduled" && previousScheduledSummaries) {
      const staleRegions = findStaleRegions(
        regionSummaries,
        previousScheduledSummaries,
      );
      if (staleRegions.length > 0) {
        const retryDelayMs =
          (config.scheduler.staleRetryDelaySeconds ?? 15) * 1000;
        console.log(
          `[Scheduler] Stale cache suspected for [${staleRegions.join(", ")}]; re-checking in ${retryDelayMs / 1000}s...`,
        );
        await sleep(retryDelayMs);
        const retried = await fetchAllRegions(staleRegions);
        regionSummaries = { ...regionSummaries, ...retried };
        lastRegionSummaries = regionSummaries;
        lastRegionFetchedAt = Date.now();
      }
    }

    if (options.source === "scheduled" || options.source === "startup") {
      previousScheduledSummaries = regionSummaries;
    }

    const embedUpdateTask = updateGuildEmbeds(regionSummaries);
    const notificationTask = shouldSendNotifications(options)
      ? runNotifications(regionSummaries)
      : Promise.resolve(
          console.log("[Notify] Skipped for this update cycle."),
        );

    await Promise.allSettled([embedUpdateTask, notificationTask]);
  });
}

async function updateGuildEmbeds(regionSummaries) {
  const entries = await getGuildConfigs();
  const embedCache = new Map();
  const now = new Date();

  for (const entry of entries) {
    if (!entry.channel_id) continue;
    const displayLocale = entry.display_locale || config.i18n.defaultLocale;
    const regionFilter = normalizeRegionKey(entry.region_filter);
    const cacheKey = `${displayLocale}|${regionFilter ?? "all"}`;
    if (!embedCache.has(cacheKey)) {
      embedCache.set(
        cacheKey,
        buildCommissionEmbed(regionSummaries, now, displayLocale, regionFilter),
      );
    }
  }

  const tasks = entries.filter((e) => e.channel_id);
  let updated = 0;
  let skipped = 0;
  const reasons = {};
  const startTime = Date.now();

  embedWarnedChannels.clear();

  const POOL_SIZE = 15;
  const results = await pooled(tasks, POOL_SIZE, async (entry) => {
    const displayLocale = entry.display_locale || config.i18n.defaultLocale;
    const regionFilter = normalizeRegionKey(entry.region_filter);
    const cacheKey = `${displayLocale}|${regionFilter ?? "all"}`;
    try {
      const result = await postOrUpdateEmbed(
        entry.guild_id,
        entry.channel_id,
        embedCache.get(cacheKey),
        entry.message_id ?? null,
      );
      if (!result.message) {
        const reason = result.reason ?? result.webhookStatus ?? "unknown";
        return { status: "skipped", reason };
      }
      if (result.message.id !== entry.message_id) {
        await setGuildMessage(
          entry.guild_id,
          entry.channel_id,
          result.message.id,
          displayLocale,
          regionFilter,
        );
      }
      return { status: "updated" };
    } catch (error) {
      return {
        status: "skipped",
        reason: `exception:${error?.message ?? "unknown"}`,
      };
    }
  });
  for (const r of results) {
    const val =
      r.status === "fulfilled"
        ? r.value
        : { status: "skipped", reason: "rejected" };
    if (val.status === "updated") {
      updated++;
    } else {
      skipped++;
      const reason = val.reason ?? "unknown";
      reasons[reason] = (reasons[reason] ?? 0) + 1;
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const reasonStr = Object.entries(reasons)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
  console.log(
    `[Embeds] Done: updated=${updated} skipped=${skipped} total=${tasks.length} elapsed=${elapsed}s${
      reasonStr ? ` (${reasonStr})` : ""
    }`,
  );
}

async function runNotifications(regionSummaries, options = {}) {
  const allSubscriptions = await getAllSubscriptions();
  const userBuckets = new Map();
  let matchedCount = 0;

  for (const [regionKey, regionData] of Object.entries(regionSummaries)) {
    if (!regionData.summary) continue;
    const summary = regionData.summary;
    const matches = findMatchingSubscriptions({
      summary,
      subscriptions: allSubscriptions,
      regionKey,
      ignoreLastNotified: options.ignoreLastNotified === true,
    });

    if (matches.length === 0) continue;
    matchedCount += matches.length;

    const regionUserBuckets = new Map();
    for (const match of matches) {
      const sub = match.subscription;
      if (!regionUserBuckets.has(sub.userId)) {
        regionUserBuckets.set(sub.userId, []);
      }
      regionUserBuckets.get(sub.userId).push(match);
    }

    for (const [userId, userMatches] of regionUserBuckets.entries()) {
      let bucket = userBuckets.get(userId);
      if (!bucket) {
        const userLocale =
          (await dbGetUserLanguage(userId)) || config.i18n.defaultLocale;
        bucket = {
          locale: userLocale,
          lines: [],
          embeds: [],
          subUpdates: [],
        };
        userBuckets.set(userId, bucket);
      }

      const embed = buildNotificationPingEmbed({
        summary,
        notifyId: userMatches[0]?.subscription?.id ?? null,
        locale: bucket.locale,
      });
      bucket.embeds.push(embed);

      for (const match of userMatches) {
        const sub = match.subscription;
        const categories = sub.categories.length ? sub.categories : ["All"];
        const missions = sub.missions.length
          ? sub.missions
          : match.snapshot.matched;
        bucket.lines.push(
          buildNotificationContentLine({
            regionKey,
            userId: sub.userId,
            missions,
            categories,
            mentionUser: false,
            locale: bucket.locale,
          }),
        );
        bucket.subUpdates.push({
          id: sub.id,
          hash: match.snapshotHash,
          prevFailCount: getEffectiveFailCount(sub),
        });
      }
    }
  }

  const batch = [];
  for (const [userId, bucket] of userBuckets.entries()) {
    batch.push({
      userId,
      payload: {
        content: bucket.lines.join("\n"),
        embeds: bucket.embeds,
      },
    });
  }

  if (batch.length === 0) {
    console.log("[Notify] No new notifications.");
    return {
      matchedCount: 0,
      sentCount: 0,
      blockedCount: 0,
      failedCount: 0,
      prunedCount: 0,
    };
  }

  console.log(
    `[Notify] Queued ${batch.length} DMs${
      options.ignoreLastNotified ? " (forced resend)" : ""
    }`,
  );
  dmQueue.enqueueBatch(batch);
  const result = await dmQueue.flush();

  const maxConsecutiveFailures =
    config.notifications.maxConsecutiveFailures ?? 3;
  const { updates, deleteIds, prunedUsers } = computeDeliveryActions({
    userBuckets,
    outcomes: result.outcomes,
    maxConsecutiveFailures,
    countFailures: options.ignoreLastNotified !== true,
  });

  if (updates.length > 0) {
    await pooled(updates, 10, (u) =>
      updateSubscriptionDelivery(u.id, {
        lastNotifiedHash: u.lastNotifiedHash,
        failCount: u.failCount,
      }),
    );
  }

  let prunedCount = 0;
  if (deleteIds.length > 0) {
    prunedCount = await deleteSubscriptionsByIds(deleteIds);
    for (const info of prunedUsers) {
      console.warn(
        `[Notify] Pruned ${info.count} subscription(s) for user=${info.userId} after ${maxConsecutiveFailures} consecutive DM failures (${info.outcome})`,
      );
    }
  }

  return {
    matchedCount,
    sentCount: result.sent,
    blockedCount: result.blocked,
    failedCount: result.failed,
    prunedCount,
  };
}

function scheduleNextHourlyTick() {
  if (hourlyTimer) {
    clearTimeout(hourlyTimer);
    hourlyTimer = null;
  }
  const delayMs = computeNextHourlyDelayMs(Date.now(), {
    delaySeconds: config.scheduler.refreshDelaySeconds,
    jitterSeconds: config.scheduler.refreshJitterSeconds,
  });
  const nextRunIso = new Date(Date.now() + delayMs).toISOString();
  console.log(`[Scheduler] Next hourly refresh scheduled for ${nextRunIso}`);
  hourlyTimer = setTimeout(async () => {
    try {
      await updateAllEmbeds({ source: "scheduled" });
    } catch (error) {
      console.warn("Scheduled update failed:", error);
    } finally {
      scheduleNextHourlyTick();
    }
  }, delayMs);
}

function startTokenMaintenance() {
  if (tokenMaintenanceTimer) {
    clearInterval(tokenMaintenanceTimer);
  }
  const intervalMs =
    config.lunoloft.tokenRefreshIntervalHours * 60 * 60 * 1000;
  tokenMaintenanceTimer = setInterval(() => {
    void refreshExpiringTokens().catch((error) =>
      console.warn("[Tokens] Periodic refresh check failed:", error),
    );
  }, intervalMs);
}

function watchTokens() {
  if (!fs.existsSync(tokensPath)) return;
  let timer = null;
  fs.watch(tokensPath, () => {
    if (Date.now() < suppressTokenWatchUntil) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      if (Date.now() < suppressTokenWatchUntil) return;
      try {
        await loadTokens();
        await updateAllEmbeds({ source: "token_watch" });
      } catch (error) {
        console.warn("Failed to refresh after token update:", error);
      }
    }, 500);
  });
}

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(config.discord.token);
  const body = [dnaCommand];
  if (config.discord.guildId) {
    await rest.put(
      Routes.applicationGuildCommands(
        config.discord.clientId,
        config.discord.guildId,
      ),
      { body },
    );
    console.log(`Registered guild commands for ${config.discord.guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(config.discord.clientId), {
      body,
    });
    console.log("Registered global commands.");
  }
}

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "dna") return;
  try {
    await handleDnaCommand(interaction, {
      isOwner: (userId) =>
        Boolean(config.discord.ownerId && userId === config.discord.ownerId),
      defaultLocale: config.i18n.defaultLocale,
      getUserLocale: async (userId) =>
        (await dbGetUserLanguage(userId)) || config.i18n.defaultLocale,
      setUserLocale: async (userId, locale) =>
        dbSetUserLanguage(userId, locale),
      shouldPromptLanguage: async (userId) => {
        const existing = await dbGetUserLanguage(userId);
        if (existing) return false;
        const now = Date.now();
        const last = languagePromptedAt.get(userId);
        const cooldownMs = config.i18n.promptCooldownHours * 60 * 60 * 1000;
        if (last && now - last < cooldownMs) return false;
        languagePromptedAt.set(userId, now);
        return true;
      },
      setGuildChannel,
      setGuildMessage,
      checkChannelAccess,
      refreshAndBuildEmbed,
      buildCommissionsEmbedForCommand,
      postOrUpdateEmbed,
      updateAllEmbeds,
      fetchAllRegions,
      runNotifications,
      addSubscription,
      listSubscriptions,
      listSubscriptionsForUser,
      removeSubscription,
      removeSubscriptionForUser,
      getTokenStatusReport,
    });
  } catch (error) {
    console.error("Interaction handler failed:", error);
  }
});

let readyHandled = false;

async function handleClientReady() {
  if (readyHandled) return;
  readyHandled = true;
  try {
    console.log(`Logged in as ${client.user?.tag}`);
    await loadTokens();
    await loadWebhooks();
    await refreshExpiringTokens();
    await registerCommands();
    await updateAllEmbeds({ source: "startup" });
    watchTokens();
    startTokenMaintenance();
    scheduleNextHourlyTick();
  } catch (error) {
    console.error("Startup failed:", error);
  }
}

client.once("clientReady", () => {
  void handleClientReady();
});

async function preflightDiscord() {
  console.log("[Boot] Preflight: checking Discord HTTP reachability...");
  const result = { tokenInvalid: false, rateLimited: false };

  const gatewayCheck = await withTimeout(
    fetch("https://discord.com/api/v10/gateway"),
    10_000,
  ).catch((error) => ({ error }));

  if (gatewayCheck?.error) {
    console.error(
      `[Boot] Preflight failed: cannot reach Discord gateway endpoint (${gatewayCheck.error?.message ?? gatewayCheck.error}).`,
    );
  } else {
    console.log(
      `[Boot] Preflight gateway check: HTTP ${gatewayCheck.status}`,
    );
    if (gatewayCheck.status === 429) {
      result.rateLimited = true;
      console.warn(
        "[Boot] Discord gateway preflight is rate-limited (HTTP 429).",
      );
    }
  }

  const meCheck = await withTimeout(
    fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: `Bot ${config.discord.token}` },
    }),
    10_000,
  ).catch((error) => ({ error }));

  if (meCheck?.error) {
    console.error(
      `[Boot] Preflight failed: token verification request failed (${meCheck.error?.message ?? meCheck.error}).`,
    );
    return result;
  }

  if (!meCheck.ok) {
    if (meCheck.status === 401) {
      result.tokenInvalid = true;
      console.error(
        "[Boot] Preflight token check failed: HTTP 401 (invalid DISCORD_TOKEN).",
      );
      return result;
    }
    if (meCheck.status === 429) {
      result.rateLimited = true;
      console.warn(
        "[Boot] Preflight token check is rate-limited (HTTP 429).",
      );
      return result;
    }
    console.error(
      `[Boot] Preflight token check failed: HTTP ${meCheck.status}. Verify DISCORD_TOKEN in panel variables.`,
    );
    return result;
  }

  console.log("[Boot] Preflight token check: OK");
  return result;
}

const loginPendingWarnTimer = setTimeout(() => {
  console.warn(
    "[Boot] Discord login still pending after 30s. This usually means outbound WS/network to Discord is blocked.",
  );
}, 30_000);

console.log("[Boot] Attempting Discord login...");
const preflight = await preflightDiscord();
if (preflight.tokenInvalid) {
  clearTimeout(loginPendingWarnTimer);
  process.exit(1);
}
if (preflight.rateLimited) {
  console.warn("[Boot] Backing off 30s before login due to Discord HTTP 429...");
  await sleep(30_000);
}
await withTimeout(client.login(config.discord.token), 45_000)
  .then(() => {
    clearTimeout(loginPendingWarnTimer);
  })
  .catch((error) => {
    clearTimeout(loginPendingWarnTimer);
    console.error(
      "Discord login failed or timed out:",
      error?.message ?? error,
    );
    process.exit(1);
  });
