import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

const TABLES = {
  guildConfig: "guild_config",
  notificationChannels: "notification_channels",
  notificationSubscriptions: "notification_subscriptions",
  userPrefs: "user_prefs",
};

let cachedClient = null;
let cachedKey = "";

function assertConfigured() {
  if (!config.supabase.url || !config.supabase.serviceRoleKey) {
    throw new Error("Supabase credentials are missing.");
  }
}

function getClient() {
  assertConfigured();
  const key = `${config.supabase.url}|${config.supabase.serviceRoleKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { persistSession: false },
    });
    cachedKey = key;
  }
  return cachedClient;
}

function toSubscription(row) {
  return {
    id: row.id,
    guildId: row.guild_id,
    userId: row.user_id,
    region: row.region,
    categories: row.categories ?? [],
    missions: row.missions ?? [],
    lastNotifiedHash: row.last_notified_hash,
    failCount: Number.isFinite(row.fail_count) ? row.fail_count : 0,
    delivery: row.delivery ?? "dm",
  };
}

async function requireResult(result) {
  if (result.error) {
    console.error("Supabase error:", result.error);
    throw result.error;
  }
  return result.data;
}

export async function setGuildChannel(
  guildId,
  channelId,
  displayLocale,
  regionFilter
) {
  const client = getClient();
  const result = await client
    .from(TABLES.guildConfig)
    .upsert(
      {
        guild_id: guildId,
        channel_id: channelId,
        message_id: null,
        display_locale: displayLocale ?? null,
        region_filter: regionFilter ?? null,
      },
      { onConflict: "guild_id" }
    )
    .select("guild_id")
    .single();
  await requireResult(result);
}

export async function setGuildMessage(
  guildId,
  channelId,
  messageId,
  displayLocale,
  regionFilter
) {
  const client = getClient();
  const result = await client
    .from(TABLES.guildConfig)
    .upsert(
      {
        guild_id: guildId,
        channel_id: channelId,
        message_id: messageId,
        display_locale: displayLocale ?? null,
        region_filter: regionFilter ?? null,
      },
      { onConflict: "guild_id" }
    )
    .select("guild_id")
    .single();
  await requireResult(result);
}

export async function getGuildConfigs() {
  const client = getClient();
  const result = await client.from(TABLES.guildConfig).select("*");
  if (result.error) throw result.error;
  return result.data ?? [];
}

export async function setNotificationChannel(guildId, channelId) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationChannels)
    .upsert(
      {
        guild_id: guildId,
        channel_id: channelId,
      },
      { onConflict: "guild_id" }
    )
    .select("guild_id")
    .single();
  await requireResult(result);
}

export async function addSubscription(payload) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .insert({
      guild_id: payload.guildId,
      user_id: payload.userId,
      region: payload.region,
      categories: payload.categories ?? [],
      missions: payload.missions ?? [],
      last_notified_hash: null,
      delivery: payload.delivery ?? "dm",
    })
    .select("id")
    .single();
  if (result.error) throw result.error;
  return {
    id: result.data.id,
    ...payload,
    lastNotifiedHash: null,
    delivery: payload.delivery ?? "dm",
  };
}

export async function listSubscriptions(guildId, userId) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .select("*")
    .eq("guild_id", guildId)
    .eq("user_id", userId)
    .order("id", { ascending: true });
  if (result.error) throw result.error;
  return (result.data ?? []).map(toSubscription);
}

export async function listSubscriptionsForUser(userId) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .select("*")
    .eq("user_id", userId)
    .order("id", { ascending: true });
  if (result.error) throw result.error;
  return (result.data ?? []).map(toSubscription);
}

export async function getAllSubscriptions() {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .select("*")
    .order("id", { ascending: true });
  if (result.error) throw result.error;
  return (result.data ?? []).map(toSubscription);
}

export async function updateSubscriptionHash(id, hash) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .update({ last_notified_hash: hash })
    .eq("id", id)
    .select("id")
    .single();
  await requireResult(result);
}

let failCountColumnSupported = true;
const memoryFailCounts = new Map();

export function getEffectiveFailCount(sub) {
  if (!failCountColumnSupported) {
    return memoryFailCounts.get(sub.id) ?? 0;
  }
  return sub.failCount ?? 0;
}

export async function updateSubscriptionDelivery(
  id,
  { lastNotifiedHash, failCount },
) {
  const client = getClient();
  const patch = {};
  if (lastNotifiedHash !== undefined) {
    patch.last_notified_hash = lastNotifiedHash;
  }
  if (failCount !== undefined) {
    if (failCountColumnSupported) {
      patch.fail_count = failCount;
    } else {
      memoryFailCounts.set(id, failCount);
    }
  }
  if (Object.keys(patch).length === 0) return;

  const result = await client
    .from(TABLES.notificationSubscriptions)
    .update(patch)
    .eq("id", id)
    .select("id")
    .single();

  if (result.error?.code === "42703" && "fail_count" in patch) {
    failCountColumnSupported = false;
    memoryFailCounts.set(id, failCount);
    delete patch.fail_count;
    if (Object.keys(patch).length === 0) return;
    const retry = await client
      .from(TABLES.notificationSubscriptions)
      .update(patch)
      .eq("id", id)
      .select("id")
      .single();
    await requireResult(retry);
    return;
  }
  await requireResult(result);
}

export async function deleteSubscriptionsByIds(ids) {
  if (!ids || ids.length === 0) return 0;
  for (const id of ids) {
    memoryFailCounts.delete(id);
  }
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .delete()
    .in("id", ids)
    .select("id");
  const data = await requireResult(result);
  return (data ?? []).length;
}

export async function removeSubscription(guildId, userId, id) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .delete()
    .eq("id", id)
    .eq("guild_id", guildId)
    .eq("user_id", userId)
    .select("id");
  const data = await requireResult(result);
  return (data ?? []).length > 0;
}

export async function removeSubscriptionForUser(userId, id) {
  const client = getClient();
  const result = await client
    .from(TABLES.notificationSubscriptions)
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  const data = await requireResult(result);
  return (data ?? []).length > 0;
}

export async function setUserLanguage(userId, language) {
  const client = getClient();
  const result = await client
    .from(TABLES.userPrefs)
    .upsert(
      {
        user_id: userId,
        language,
      },
      { onConflict: "user_id" }
    )
    .select("user_id")
    .single();
  await requireResult(result);
}

export async function getUserLanguage(userId) {
  const client = getClient();
  const result = await client
    .from(TABLES.userPrefs)
    .select("language")
    .eq("user_id", userId)
    .maybeSingle();
  if (result.error) throw result.error;
  return result.data?.language ?? null;
}
