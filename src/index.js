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
  updateSubscriptionHash,
  setUserLanguage as dbSetUserLanguage,
  getUserLanguage as dbGetUserLanguage,
} from "./storage/supabase.js";
import { fetchCommissions, summarizeCommissions } from "./api/lunoloft.js";
import { buildCommissionEmbed } from "./embeds/commissionEmbed.js";
import { dnaCommand, handleDnaCommand } from "./commands/dna.js";
import { findMatchingSubscriptions } from "./notifications.js";
import {
  buildNotificationPingEmbed,
  buildNotificationContentLine,
} from "./embeds/notificationPingEmbed.js";
import { DmQueue } from "./notifications/dmQueue.js";
import { initLogger, registerProcessHandlers } from "./logging/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.resolve(rootDir, "data");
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
const webhookWarnedChannels = new Set();
const embedWarnedChannels = new Set();

let regionTokens = {};
let channelWebhooks = {};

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

/**
 * Run async tasks with a sliding-window concurrency limit.
 * Unlike batch-of-N, a new task starts as soon as any slot frees up.
 * @param {Array} items
 * @param {number} concurrency
 * @param {(item: any) => Promise<any>} fn
 * @returns {Promise<PromiseSettledResult[]>}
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

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.promises.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

async function loadTokens() {
  const raw = await readJson(tokensPath, {});
  const next = {};
  for (const [key, value] of Object.entries(raw || {})) {
    if (typeof value === "string") {
      next[key] = value;
    } else if (value && typeof value === "object" && value.token) {
      next[key] = value.token;
    }
  }
  regionTokens = next;
}

async function loadWebhooks() {
  channelWebhooks = await readJson(webhooksPath, {});
}

// One-time: clear the cache so ensureChannelWebhook re-discovers & reclaims
// the correct (oldest) webhook per channel and cleans up duplicates.
async function resetWebhookCache() {
  channelWebhooks = {};
  await saveWebhooks();
  console.log(
    "[Embeds] Webhook cache cleared — will reclaim from Discord on first cycle",
  );
}

async function saveWebhooks() {
  await fs.promises.writeFile(
    webhooksPath,
    JSON.stringify(channelWebhooks, null, 2),
    "utf8",
  );
}

function getWebhookConfig(channelId) {
  return channelWebhooks[channelId] ?? null;
}

async function ensureChannelWebhook(channel) {
  // 1. Check local cache first (fastest path)
  const existing = getWebhookConfig(channel.id);
  if (existing?.id && existing?.token) {
    return {
      client: new WebhookClient({ id: existing.id, token: existing.token }),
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

  // 2. Cache miss — look for an existing webhook the bot owns in this channel
  try {
    const webhooks = await channel.fetchWebhooks();
    const ourWebhooks = webhooks.filter(
      (wh) => wh.owner?.id === client.user?.id && wh.token,
    );
    if (ourWebhooks.size > 0) {
      // Pick the oldest one (most likely the one that sent the existing messages)
      const sorted = [...ourWebhooks.values()].sort(
        (a, b) => (a.createdTimestamp ?? 0) - (b.createdTimestamp ?? 0),
      );
      const ours = sorted[0];
      channelWebhooks[channel.id] = { id: ours.id, token: ours.token };
      await saveWebhooks();
      console.log(
        `[Embeds] Reclaimed existing webhook for channel=${channel.id}`,
      );

      // Clean up duplicates (delete any extras the bot owns)
      for (const dupe of sorted.slice(1)) {
        dupe.delete("Duplicate bot webhook cleanup").catch(() => {});
      }

      return {
        client: new WebhookClient({ id: ours.id, token: ours.token }),
        status: "reclaimed",
      };
    }
  } catch {
    // fetchWebhooks can fail if perms changed between checks — fall through to create
  }

  // 3. No existing webhook found — create a new one
  const name = config.webhook?.name ?? client.user?.username ?? "Lunoloft";
  const avatar =
    config.webhook?.avatarUrl ?? client.user?.displayAvatarURL() ?? null;
  const webhook = await channel.createWebhook({ name, avatar });
  channelWebhooks[channel.id] = { id: webhook.id, token: webhook.token };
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
  await dbSetGuildChannel(guildId, channelId, displayLocale, regionFilter);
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
    regionFilter,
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
    region,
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

async function fetchAllRegions() {
  const regions = ["asia", "america", "europe", "hmt", "sea"];
  const results = {};

  for (const region of regions) {
    const token = regionTokens[region];
    if (!token) {
      results[region] = { error: "Token missing" };
      continue;
    }
    try {
      const instances = await fetchCommissions(region, token);
      results[region] = { summary: summarizeCommissions(instances) };
    } catch (error) {
      results[region] = {
        error: error?.message ? error.message : "Fetch failed",
      };
    }
  }

  return results;
}

async function refreshAndBuildEmbed(locale, regionFilter = null) {
  const regionSummaries = await fetchAllRegions();
  return buildCommissionEmbed(
    regionSummaries,
    new Date(),
    locale,
    regionFilter,
  );
}

async function postOrUpdateEmbed(guildId, channelId, embed, existingMessageId) {
  // 15s timeout — generous enough for normal ops under concurrency control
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
  // Use cache first — only fetch from API if not cached
  let channel = client.channels.cache.get(channelId);
  if (!channel) {
    channel = await client.channels.fetch(channelId).catch(() => null);
  }
  if (
    !channel ||
    !(
      channel.type === ChannelType.GuildText ||
      channel.type === ChannelType.GuildAnnouncement
    )
  ) {
    return {
      message: null,
      webhookStatus: "skipped",
      reason: "channel_not_found",
    };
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
    return {
      message: null,
      webhookStatus: "missing_perms",
      reason: "missing_perms",
    };
  }

  const webhookInfo = await ensureChannelWebhook(channel).catch(() => {
    return { client: null, status: "error" };
  });

  // --- Webhook path (preferred) ---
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
        // 10008 = Unknown Message (deleted), 10003 = Unknown Channel
        // Fall through to send a brand-new message instead of giving up
        if (error?.code !== 10008 && error?.code !== 10003) {
          return {
            message: null,
            webhookStatus: "edit_failed",
            reason: `webhook_edit:${error?.code ?? error?.message ?? "unknown"}`,
          };
        }
        // message was deleted — clear the stale ID and send fresh below
        console.log(
          `[Embeds] Stale message_id for guild=${guildId}, sending new message`,
        );
      }
    }

    // No existing message (or stale one was cleared) — send new via webhook
    try {
      const sent = await webhookInfo.client.send({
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

  // --- Bot fallback (no webhook available) ---
  if (existingMessageId) {
    try {
      const message = await channel.messages.fetch(existingMessageId);
      await message.edit({ embeds: [embed] });
      return { message, webhookStatus: webhookInfo.status };
    } catch {
      // Stale message — fall through to send a new one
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

async function updateAllEmbeds(options = {}) {
  const regionSummaries = await fetchAllRegions();

  // Run embed updates and DM notifications in parallel
  const embedUpdateTask = updateGuildEmbeds(regionSummaries);
  const notificationTask = shouldSendNotifications(options)
    ? runNotifications(regionSummaries)
    : Promise.resolve(
        console.log("[Notify] Skipped for this update cycle."),
      );

  await Promise.allSettled([embedUpdateTask, notificationTask]);
}

async function updateGuildEmbeds(regionSummaries) {
  const entries = await getGuildConfigs();
  const embedCache = new Map();
  const now = new Date();

  // Pre-build all needed embeds synchronously (no API calls)
  for (const entry of entries) {
    if (!entry.channel_id) continue;
    const displayLocale = entry.display_locale || config.i18n.defaultLocale;
    const regionFilter = entry.region_filter ?? null;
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

  // Clear warned channels so warnings can fire again each cycle
  embedWarnedChannels.clear();

  // Sliding-window pool — up to 15 guilds in-flight at once.
  const POOL_SIZE = 15;
  const results = await pooled(tasks, POOL_SIZE, async (entry) => {
    const displayLocale = entry.display_locale || config.i18n.defaultLocale;
    const regionFilter = entry.region_filter ?? null;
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
      await setGuildMessage(
        entry.guild_id,
        entry.channel_id,
        result.message.id,
        displayLocale,
        regionFilter,
      );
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
  let updated = false;
  const allSubscriptions = await getAllSubscriptions();
  const userBuckets = new Map();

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
        bucket = { locale: userLocale, lines: [], embeds: [], subs: 0 };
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
        await updateSubscriptionHash(sub.id, match.snapshotHash);
        bucket.subs += 1;
        updated = true;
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
  if (batch.length > 0) {
    console.log(
      `[Notify] Queued ${batch.length} DMs${
        options.ignoreLastNotified ? " (forced resend)" : ""
      }`,
    );
    dmQueue.enqueueBatch(batch);
    await dmQueue.flush();
  } else {
    console.log("[Notify] No new notifications.");
  }
}

function startHourlyTicker() {
  let lastHourKey = null;
  setInterval(() => {
    const now = new Date();
    const hourKey = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}`;
    if (hourKey === lastHourKey) return;
    if (now.getUTCMinutes() >= 2) return;
    lastHourKey = hourKey;
    updateAllEmbeds({ source: "scheduled" }).catch((error) =>
      console.warn("Scheduled update failed:", error),
    );
  }, 30 * 1000);
}

function watchTokens() {
  let timer = null;
  fs.watch(tokensPath, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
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
      refreshAndBuildEmbed,
      postOrUpdateEmbed,
      updateAllEmbeds,
      fetchAllRegions,
      runNotifications,
      addSubscription,
      listSubscriptions,
      listSubscriptionsForUser,
      removeSubscription,
      removeSubscriptionForUser,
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
    await registerCommands();
    await updateAllEmbeds({ source: "startup" });
    watchTokens();
    startHourlyTicker();
  } catch (error) {
    console.error("Startup failed:", error);
  }
}

client.once("clientReady", () => {
  void handleClientReady();
});

async function preflightDiscord() {
  console.log("[Boot] Preflight: checking Discord HTTP reachability...");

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
    return;
  }

  if (!meCheck.ok) {
    console.error(
      `[Boot] Preflight token check failed: HTTP ${meCheck.status}. Verify DISCORD_TOKEN in panel variables.`,
    );
    return;
  }

  console.log("[Boot] Preflight token check: OK");
}

const loginPendingWarnTimer = setTimeout(() => {
  console.warn(
    "[Boot] Discord login still pending after 30s. This usually means outbound WS/network to Discord is blocked.",
  );
}, 30_000);

console.log("[Boot] Attempting Discord login...");
await preflightDiscord();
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
