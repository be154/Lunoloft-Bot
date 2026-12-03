import { EmbedBuilder } from "discord.js";
import { config } from "../config.js";
import {
  t,
  translateCategory,
  translateMission,
  translateRegion,
} from "../i18n/index.js";

const REGION_ORDER = ["asia", "america", "europe", "hmt", "sea"];
const REGION_NAMES = {
  asia: "ASIA",
  america: "AMERICA",
  europe: "EUROPE",
  hmt: "HMT",
  sea: "SEA",
};

const REGION_HEADER_EMOJI = "<:armoury_select:1456550229280161935>";
const CHAR_EMOJI = "<:covert_character:1456549443531837441>";
const WEAPON_EMOJI = "<:covert_weapon:1456549509269291080>";
const WEDGE_EMOJI = "<:covert_wedge:1456549544731873432>";

function categoryEmoji(label) {
  if (label === "Character") return CHAR_EMOJI;
  if (label === "Weapon") return WEAPON_EMOJI;
  return WEDGE_EMOJI;
}

function formatMissionList(missions, locale, fallback) {
  if (!missions || missions.length === 0) {
    return fallback ?? t(locale, "embed.soonLabel");
  }
  return missions
    .map((mission) => `> ${translateMission(locale, mission)}`)
    .join("\n");
}

export function buildCommissionEmbed(
  regionSummaries,
  updatedAt,
  locale = "en",
  regionFilter = null
) {
  const embed = new EmbedBuilder()
    .setAuthor({
      name: t(locale, "embed.authorName"),
      iconURL: config.embed.authorIcon,
      url: config.embed.authorUrl,
    })
    .setColor(config.embed.color)
    .setThumbnail(config.embed.thumbnail)
    .setFooter({
      text: config.embed.footerText,
      iconURL: config.embed.footerIcon,
    })
    .setTimestamp(updatedAt ?? new Date());

  const fields = [];
  const regionsToShow =
    regionFilter && REGION_ORDER.includes(regionFilter)
      ? [regionFilter]
      : REGION_ORDER;

  for (const regionKey of regionsToShow) {
    const regionName = translateRegion(locale, regionKey);
    const regionData = regionSummaries[regionKey];

    fields.push({
      name: `${REGION_HEADER_EMOJI} ${regionName} ${REGION_HEADER_EMOJI}`,
      value: "_ _",
    });

    if (regionData && regionData.error) {
      fields.push(
        {
          name: `${CHAR_EMOJI} ${t(locale, "embed.commissionCharacter")}`,
          value: formatMissionList([], locale, regionData.error),
          inline: true,
        },
        {
          name: `${WEAPON_EMOJI} ${t(locale, "embed.commissionWeapon")}`,
          value: formatMissionList([], locale, regionData.error),
          inline: true,
        },
        {
          name: `${WEDGE_EMOJI} ${t(locale, "embed.commissionWedge")}`,
          value: formatMissionList([], locale, regionData.error),
          inline: true,
        }
      );
      fields.push({ name: "_ _", value: "_ _" });
      continue;
    }

    const summary = regionData?.summary ?? [];
    if (summary.length === 0) {
      fields.push(
        {
          name: `${CHAR_EMOJI} ${t(locale, "embed.commissionCharacter")}`,
          value: t(locale, "embed.soonLabel"),
          inline: true,
        },
        {
          name: `${WEAPON_EMOJI} ${t(locale, "embed.commissionWeapon")}`,
          value: t(locale, "embed.soonLabel"),
          inline: true,
        },
        {
          name: `${WEDGE_EMOJI} ${t(locale, "embed.commissionWedge")}`,
          value: t(locale, "embed.soonLabel"),
          inline: true,
        }
      );
      fields.push({ name: "_ _", value: "_ _" });
      continue;
    }

    for (const category of summary) {
      const label = translateCategory(locale, category.label);
      const missions = category.missions;
      fields.push({
        name: `${categoryEmoji(category.label)} ${label}`,
        value: formatMissionList(missions, locale, t(locale, "embed.soonLabel")),
        inline: true,
      });
    }

    fields.push({ name: "_ _", value: "_ _" });
  }

  embed.setFields(fields);
  return embed;
}
