import crypto from "crypto";
import { normalizeMissionName } from "./api/lunoloft.js";
import { normalizeRegionKey } from "./regions.js";
import { en } from "./i18n/en.js";
import { es } from "./i18n/es.js";
import { fr } from "./i18n/fr.js";
import { jp } from "./i18n/jp.js";
import { ko } from "./i18n/ko.js";
import { ru } from "./i18n/ru.js";
import { zhHans } from "./i18n/zh-Hans.js";
import { zhHant } from "./i18n/zh-Hant.js";

const CATEGORY_KEYS = [
  { canonical: "Character", key: "commissionCharacter" },
  { canonical: "Weapon", key: "commissionWeapon" },
  { canonical: "Demon Wedge", key: "commissionWedge" },
];
const LOCALES = [en, es, fr, jp, ko, ru, zhHans, zhHant];

function normalizeCategoryKey(value) {
  return (value || "").trim().toLowerCase();
}

const MISSION_SYNONYMS = new Map([["defence", "Defense"]]);

function buildMissionAliases() {
  const aliases = new Map();
  for (const locale of LOCALES) {
    const missions = locale?.missions ?? {};
    for (const [rawCanonical, localized] of Object.entries(missions)) {
      const canonical =
        MISSION_SYNONYMS.get(normalizeMissionName(rawCanonical)) ?? rawCanonical;
      aliases.set(normalizeMissionName(rawCanonical), canonical);
      aliases.set(normalizeMissionName(canonical), canonical);
      if (typeof localized === "string") {
        aliases.set(normalizeMissionName(localized), canonical);
      }
    }
  }
  return aliases;
}

function buildCategoryAliases() {
  const aliases = new Map();
  for (const locale of LOCALES) {
    const embed = locale?.embed ?? {};
    for (const { canonical, key } of CATEGORY_KEYS) {
      const localized = embed[key];
      aliases.set(normalizeCategoryKey(canonical), canonical);
      if (typeof localized === "string") {
        aliases.set(normalizeCategoryKey(localized), canonical);
      }
    }
    if (typeof embed.allLabel === "string") {
      aliases.set(normalizeCategoryKey(embed.allLabel), "All");
    }
  }
  aliases.set(normalizeCategoryKey("All"), "All");
  return aliases;
}

const MISSION_ALIASES = buildMissionAliases();
const CATEGORY_ALIASES = buildCategoryAliases();

function resolveCanonicalMission(name) {
  if (!name) return null;
  const key = normalizeMissionName(name);
  const canonical = MISSION_ALIASES.get(key) ?? name;
  return normalizeMissionName(canonical);
}

function buildCommissionMap(summary) {
  const map = {};
  for (const entry of summary) {
    map[entry.label] = entry.missions.map((mission) =>
      resolveCanonicalMission(mission),
    );
  }
  return map;
}

function hashSnapshot(snapshot) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");
}

function normalizeCategories(categories) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return ["All"];
  }
  return categories
    .map((category) => {
      const key = normalizeCategoryKey(category);
      return CATEGORY_ALIASES.get(key) ?? category;
    })
    .filter((category) => Boolean(category));
}

function normalizeMissions(missions) {
  if (!Array.isArray(missions)) {
    return [];
  }
  return missions
    .map((mission) => {
      if (!mission) return null;
      const key = normalizeMissionName(mission);
      return MISSION_ALIASES.get(key) ?? mission;
    })
    .filter((mission) => Boolean(mission));
}

function buildOrderSnapshot({ commissionMap }) {
  const orderedCategories = Object.keys(commissionMap).sort();
  const categoryMissions = {};
  for (const category of orderedCategories) {
    categoryMissions[category] = commissionMap[category] || [];
  }
  return { orderedCategories, categoryMissions };
}

export function findMatchingSubscriptions({
  summary,
  subscriptions,
  regionKey,
  ignoreLastNotified = false,
}) {
  const commissionMap = buildCommissionMap(summary);
  const matches = [];

  for (const sub of subscriptions) {
    if (normalizeRegionKey(sub.region) !== normalizeRegionKey(regionKey)) {
      continue;
    }
    const categories = normalizeCategories(sub.categories);
    const missions = normalizeMissions(sub.missions);

    const categoryList = categories.includes("All")
      ? Object.keys(commissionMap)
      : categories;

    const orderSnapshot = buildOrderSnapshot({ commissionMap });
    let matchedMissions = [];
    if (missions.length === 0) {
      matchedMissions = categoryList.flatMap((cat) => commissionMap[cat] || []);
    } else {
      const wanted = missions.map((mission) => normalizeMissionName(mission));
      for (const cat of categoryList) {
        const available = commissionMap[cat] || [];
        for (const item of wanted) {
          if (available.includes(item)) {
            matchedMissions.push(item);
          }
        }
      }
    }

    if (matchedMissions.length === 0) continue;

    const snapshot = {
      region: regionKey,
      categories,
      missions,
      orderSnapshot,
      matched: Array.from(new Set(matchedMissions)).sort(),
    };
    const snapshotHash = hashSnapshot(snapshot);

    if (!ignoreLastNotified && sub.lastNotifiedHash === snapshotHash) {
      continue;
    }

    matches.push({ subscription: sub, snapshotHash, snapshot });
  }

  return matches;
}

/**
 * Determine DB updates and deletions after a DM batch finishes.
 * Subscriptions with >= maxConsecutiveFailures consecutive failed/blocked deliveries are pruned.
 */
export function computeDeliveryActions({
  userBuckets,
  outcomes,
  maxConsecutiveFailures = 3,
  countFailures = true,
}) {
  const updates = [];
  const deleteIds = [];
  const prunedUsers = [];

  for (const [userId, bucket] of userBuckets.entries()) {
    const outcome = outcomes.get(userId);
    if (outcome === "sent") {
      for (const item of bucket.subUpdates) {
        updates.push({
          id: item.id,
          lastNotifiedHash: item.hash,
          failCount: 0,
        });
      }
      continue;
    }

    if (outcome !== "blocked" && outcome !== "failed") {
      continue;
    }

    if (!countFailures) {
      if (outcome === "blocked") {
        for (const item of bucket.subUpdates) {
          updates.push({ id: item.id, lastNotifiedHash: item.hash });
        }
      }
      continue;
    }

    let prunedForUser = 0;
    for (const item of bucket.subUpdates) {
      const nextFailCount = (item.prevFailCount ?? 0) + 1;
      if (nextFailCount >= maxConsecutiveFailures) {
        deleteIds.push(item.id);
        prunedForUser += 1;
      } else {
        updates.push({
          id: item.id,
          failCount: nextFailCount,
          ...(outcome === "blocked" ? { lastNotifiedHash: item.hash } : {}),
        });
      }
    }
    if (prunedForUser > 0) {
      prunedUsers.push({ userId, outcome, count: prunedForUser });
    }
  }

  return { updates, deleteIds, prunedUsers };
}
