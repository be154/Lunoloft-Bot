import { config } from "../config.js";
import { normalizeRegionKey } from "../regions.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { fr } from "./fr.js";
import { jp } from "./jp.js";
import { ko } from "./ko.js";
import { ru } from "./ru.js";
import { zhHans } from "./zh-Hans.js";
import { zhHant } from "./zh-Hant.js";

const translations = {
  en,
  es,
  fr,
  ja: jp,
  jp,
  ko,
  ru,
  "zh-Hans": zhHans,
  "zh-Hant": zhHant,
};

function resolveLocale(locale) {
  if (!locale) return config.i18n.defaultLocale;
  if (translations[locale]) return locale;
  return config.i18n.defaultLocale;
}

function lookup(obj, path) {
  return path.split(".").reduce((acc, key) => (acc ? acc[key] : undefined), obj);
}

export function t(locale, key, vars = {}) {
  const resolved = resolveLocale(locale);
  const value =
    lookup(translations[resolved], key) ??
    lookup(translations[config.i18n.defaultLocale], key) ??
    key;
  if (typeof value !== "string") return value;
  return value.replace(/\{\{(\w+)\}\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? vars[name] : ""
  );
}

export function getLocaleLabel(locale) {
  const resolved = resolveLocale(locale);
  return translations[resolved]?.localeName ?? resolved;
}

export function translateMission(locale, name) {
  const resolved = resolveLocale(locale);
  const normalized = typeof name === "string" ? name.replace(/\s*∞$/, "") : name;
  return (
    translations[resolved]?.missions?.[normalized] ??
    translations[config.i18n.defaultLocale]?.missions?.[normalized] ??
    normalized
  );
}

export function translateCategory(locale, name) {
  const map = {
    Character: "embed.commissionCharacter",
    Weapon: "embed.commissionWeapon",
    "Demon Wedge": "embed.commissionWedge",
  };
  if (name === "All") {
    return t(locale, "embed.allLabel");
  }
  return t(locale, map[name] ?? name);
}

export function translateRegion(locale, regionKey) {
  const normalized = normalizeRegionKey(regionKey) ?? regionKey;
  const map = {
    asia: "embed.regionAsia",
    america: "embed.regionAmerica",
    europe: "embed.regionEurope",
  };
  return t(locale, map[normalized] ?? normalized);
}
