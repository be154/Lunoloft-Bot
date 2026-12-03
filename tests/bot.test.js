import test from "node:test";
import assert from "node:assert/strict";
import { ChannelType } from "discord.js";
import { ACTIVE_REGIONS, normalizeRegionKey } from "../src/regions.js";
import {
  computeNextHourlyDelayMs,
  findStaleRegions,
} from "../src/scheduler.js";
import {
  computeDeliveryActions,
  findMatchingSubscriptions,
} from "../src/notifications.js";
import { buildCommissionEmbed } from "../src/embeds/commissionEmbed.js";
import { buildNotificationListEmbeds } from "../src/embeds/notificationListEmbed.js";
import { dnaCommand, handleDnaCommand } from "../src/commands/dna.js";
import { DmQueue } from "../src/notifications/dmQueue.js";
import {
  decodeTokenMetadata,
  isAuthFailure,
  summarizeCommissions,
} from "../src/api/lunoloft.js";

test("region normalization accepts active regions only", () => {
  assert.deepEqual(ACTIVE_REGIONS, ["asia", "america", "europe"]);
  assert.equal(normalizeRegionKey("asia"), "asia");
  assert.equal(normalizeRegionKey("ASIA"), "asia");
  assert.equal(normalizeRegionKey("america"), "america");
  assert.equal(normalizeRegionKey("europe"), "europe");
  assert.equal(normalizeRegionKey("hmt"), null);
  assert.equal(normalizeRegionKey("sea"), null);
  assert.equal(normalizeRegionKey("all"), null);
});

test("subscriptions match Defense/Defence synonym across active regions", () => {
  const summary = [
    { label: "Character", missions: ["Capture", "Hedge"] },
    { label: "Weapon", missions: ["Defence ∞"] },
    { label: "Demon Wedge", missions: ["Dismantle"] },
  ];
  const subs = [
    { id: 1, userId: "u1", region: "asia", categories: ["Character"], missions: ["Capture"], lastNotifiedHash: null },
    { id: 2, userId: "u2", region: "asia", categories: ["Weapon"], missions: ["Defense"], lastNotifiedHash: null },
    { id: 3, userId: "u3", region: "america", categories: ["All"], missions: [], lastNotifiedHash: null },
  ];
  const matches = findMatchingSubscriptions({
    summary,
    subscriptions: subs,
    regionKey: "asia",
  });
  assert.deepEqual(
    matches.map((m) => m.subscription.id),
    [1, 2],
  );
});

test("commission embed renders 3 merged regions and handles regionFilter", () => {
  const summaries = {
    asia: { summary: [{ label: "Character", missions: ["Capture"] }, { label: "Weapon", missions: [] }, { label: "Demon Wedge", missions: [] }] },
    america: { summary: [{ label: "Character", missions: ["Escort"] }, { label: "Weapon", missions: [] }, { label: "Demon Wedge", missions: [] }] },
    europe: { summary: [{ label: "Character", missions: ["Hedge"] }, { label: "Weapon", missions: [] }, { label: "Demon Wedge", missions: [] }] },
  };
  const allEmbed = buildCommissionEmbed(summaries, new Date(), "en", null).toJSON();
  const headers = allEmbed.fields.filter((f) => f.value === "_ _" && f.name !== "_ _").map((f) => f.name);
  assert.equal(headers.length, 3);
  assert.match(headers[0], /ASIA \/ HMT \/ SEA/);

  const asiaEmbed = buildCommissionEmbed(summaries, new Date(), "en", "asia").toJSON();
  const asiaHeaders = asiaEmbed.fields.filter((f) => f.value === "_ _" && f.name !== "_ _").map((f) => f.name);
  assert.equal(asiaHeaders.length, 1);
  assert.match(asiaHeaders[0], /ASIA \/ HMT \/ SEA/);
});

test("hourly scheduler waits 35-40s past top of hour and detects stale cache", () => {
  const topOfHour = Date.UTC(2026, 11, 3, 10, 0, 5);
  const delay1 = computeNextHourlyDelayMs(topOfHour, {
    delaySeconds: 35,
    jitterSeconds: 5,
    randomFn: () => 0,
  });
  assert.equal(delay1, 30_000);

  const pastWindow = Date.UTC(2026, 11, 3, 10, 0, 42);
  const delay2 = computeNextHourlyDelayMs(pastWindow, {
    delaySeconds: 35,
    jitterSeconds: 5,
    randomFn: () => 0.5,
  });
  assert.equal(delay2, (60 * 60 - 42 + 37) * 1000);

  const prev = {
    asia: { summary: [{ label: "Character", missions: ["Capture"] }] },
    america: { summary: [{ label: "Character", missions: ["Escort"] }] },
  };
  const curr = {
    asia: { summary: [{ label: "Character", missions: ["Capture"] }] },
    america: { summary: [{ label: "Character", missions: ["Hedge"] }] },
  };
  assert.deepEqual(findStaleRegions(curr, prev), ["asia"]);
});

test("notification list embeds chunk past Discord 25-field limit", () => {
  const subs = Array.from({ length: 27 }, (_, i) => ({
    id: i + 1,
    region: "asia",
    categories: ["Character"],
    missions: [],
  }));
  const embeds = buildNotificationListEmbeds(subs, "User#0001", "en");
  assert.equal(embeds.length, 2);
  assert.equal(embeds[0].toJSON().fields.length, 25);
  assert.equal(embeds[1].toJSON().fields.length, 2);
  assert.match(embeds[0].toJSON().fields[0].name, /ASIA \/ HMT \/ SEA/);
});

test("dnaCommand localizations have no duplicates, valid lowercase names, and ordered options", () => {
  const seenPerLocale = new Map();
  for (const sub of dnaCommand.options) {
    assert.match(sub.name, /^[a-z0-9_-]{1,32}$/);
    for (const [loc, localized] of Object.entries(sub.nameLocalizations || {})) {
      assert.equal(localized, localized.toLowerCase(), `Locale ${loc} subcommand ${sub.name} must be lowercase`);
      assert.ok(!localized.includes(" "), `Locale ${loc} subcommand ${localized} must not contain spaces`);
      if (!seenPerLocale.has(loc)) seenPerLocale.set(loc, new Set());
      assert.ok(!seenPerLocale.get(loc).has(localized), `Duplicate localized name ${localized} in ${loc}`);
      seenPerLocale.get(loc).add(localized);
    }
    let seenOptional = false;
    for (const opt of sub.options || []) {
      if (opt.required) {
        assert.equal(seenOptional, false, `Required option ${opt.name} after optional in ${sub.name}`);
      } else {
        seenOptional = true;
      }
    }
  }
});

test("handleDnaCommand deduplicates notify_add, normalizes All/Any, and uses user-wide list/remove in guilds", async () => {
  const subs = [];
  let nextId = 1;
  const replies = [];
  const makeInteraction = (subcommand, opts = {}, guildId = "guild-1") => ({
    id: "int-1",
    guildId,
    user: { id: "user-1", tag: "User#1" },
    deferred: false,
    replied: false,
    options: {
      getSubcommand: () => subcommand,
      getString: (k) => opts[k] ?? null,
      getInteger: (k) => opts[k] ?? null,
      getChannel: () => null,
    },
    async deferReply() {
      this.deferred = true;
    },
    async editReply(payload) {
      replies.push(payload);
    },
    async followUp() {},
  });

  const ctx = {
    defaultLocale: "en",
    isOwner: () => true,
    getUserLocale: async () => "en",
    shouldPromptLanguage: async () => false,
    addSubscription: async (payload) => {
      const row = { id: nextId++, ...payload };
      subs.push(row);
      return row;
    },
    listSubscriptionsForUser: async (userId) => subs.filter((s) => s.userId === userId),
    removeSubscriptionForUser: async (userId, id) => {
      const idx = subs.findIndex((s) => s.userId === userId && s.id === id);
      if (idx < 0) return false;
      subs.splice(idx, 1);
      return true;
    },
  };

  await handleDnaCommand(
    makeInteraction("notify_add", { region: "asia", category: "All", category2: "Character", mission: "Any" }, "dm-none"),
    ctx,
  );
  assert.equal(subs.length, 1);
  assert.deepEqual(subs[0].categories, ["All"]);
  assert.deepEqual(subs[0].missions, []);

  // Duplicate check
  await handleDnaCommand(
    makeInteraction("notify_add", { region: "asia", category: "All" }, "guild-2"),
    ctx,
  );
  assert.equal(subs.length, 1);
  assert.match(replies.at(-1).content, /already have an identical subscription/i);

  // List from a guild still returns DM subscription
  await handleDnaCommand(makeInteraction("notify_list", {}, "guild-2"), ctx);
  assert.equal(replies.at(-1).embeds.length, 1);

  // Remove from a guild removes DM subscription
  await handleDnaCommand(makeInteraction("notify_remove", { id: 1 }, "guild-2"), ctx);
  assert.equal(subs.length, 0);
  assert.match(replies.at(-1).content, /Removed subscription 1/);

  // set_channel requires guild
  const dmReplies = [];
  const dmInt = makeInteraction("set_channel", {}, null);
  dmInt.reply = async (p) => dmReplies.push(p);
  await handleDnaCommand(dmInt, ctx);
  assert.match(dmReplies[0].content, /server/i);

  // set_channel checks channel access
  const guildSetInt = makeInteraction("set_channel", {}, "guild-1");
  guildSetInt.memberPermissions = { has: () => true };
  guildSetInt.channel = { id: "ch-1", type: ChannelType.GuildText };
  await handleDnaCommand(guildSetInt, {
    ...ctx,
    checkChannelAccess: async () => ({ ok: false, reason: "missing_perms" }),
  });
  assert.match(replies.at(-1).content, /permission/i);
});

test("DmQueue treats 50007 and 50278 as blocked and resolves concurrent flush waiters", async () => {
  const fakeClient = {
    users: {
      cache: new Map([
        ["u-ok", { send: async () => {} }],
        ["u-50278", { send: async () => { const e = new Error("no mutual"); e.code = 50278; throw e; } }],
        ["u-50007", { send: async () => { const e = new Error("blocked"); e.code = 50007; throw e; } }],
      ]),
    },
  };
  const queue = new DmQueue(fakeClient, { intervalMs: 1, concurrency: 2, maxRetries: 1 });
  queue.enqueueBatch([
    { userId: "u-ok", payload: { content: "hi" } },
    { userId: "u-50278", payload: { content: "hi" } },
    { userId: "u-50007", payload: { content: "hi" } },
  ]);
  const [r1, r2] = await Promise.all([queue.flush(), queue.flush()]);
  assert.equal(r1.sent, 1);
  assert.equal(r1.blocked, 2);
  assert.equal(r1.failed, 0);
  assert.equal(r1.outcomes.get("u-ok"), "sent");
  assert.equal(r1.outcomes.get("u-50278"), "blocked");
  assert.equal(r2.sent, 1);
});

test("lunoloft helpers detect auth failures, decode JWT created, and summarize commissions", () => {
  assert.equal(isAuthFailure(200, { code: 220, msg: "User identity verification failed." }), true);
  assert.equal(isAuthFailure(200, { code: 200, success: true }), false);

  const payloadB64 = Buffer.from(JSON.stringify({ created: 1795726363917, userId: "123" })).toString("base64url");
  const meta = decodeTokenMetadata(`hdr.${payloadB64}.sig`);
  assert.equal(meta.createdAt, 1795726363917);
  assert.equal(meta.userId, "123");

  const summary = summarizeCommissions([
    { instances: [{ name: "Capture" }] },
    { instances: [{ name: "Defence ∞" }] },
    { instances: [{ name: "Hedge" }] },
  ]);
  assert.deepEqual(summary, [
    { label: "Character", missions: ["Capture"] },
    { label: "Weapon", missions: ["Defence ∞"] },
    { label: "Demon Wedge", missions: ["Hedge"] },
  ]);
});

test("computeDeliveryActions resets fail_count on send and prunes after 3 consecutive failures", () => {
  const userBuckets = new Map([
    [
      "u-sent",
      { subUpdates: [{ id: 10, hash: "h1", prevFailCount: 2 }] },
    ],
    [
      "u-warn",
      { subUpdates: [{ id: 11, hash: "h2", prevFailCount: 1 }] },
    ],
    [
      "u-prune-blocked",
      { subUpdates: [{ id: 12, hash: "h3", prevFailCount: 2 }] },
    ],
    [
      "u-prune-failed",
      { subUpdates: [{ id: 13, hash: "h4", prevFailCount: 2 }] },
    ],
  ]);
  const outcomes = new Map([
    ["u-sent", "sent"],
    ["u-warn", "blocked"],
    ["u-prune-blocked", "blocked"],
    ["u-prune-failed", "failed"],
  ]);

  const { updates, deleteIds, prunedUsers } = computeDeliveryActions({
    userBuckets,
    outcomes,
    maxConsecutiveFailures: 3,
    countFailures: true,
  });

  assert.deepEqual(updates, [
    { id: 10, lastNotifiedHash: "h1", failCount: 0 },
    { id: 11, failCount: 2, lastNotifiedHash: "h2" },
  ]);
  assert.deepEqual(deleteIds, [12, 13]);
  assert.equal(prunedUsers.length, 2);
});
