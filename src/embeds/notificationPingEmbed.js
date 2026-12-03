import { EmbedBuilder } from "discord.js";
import {
  t,
  translateCategory,
  translateMission,
  translateRegion,
} from "../i18n/index.js";

const DEFAULT_THUMBNAIL =
  "https://media.discordapp.net/attachments/1454700344109043863/1454700357388210331/aY4EUJ9.png?ex=6958a248&is=695750c8&hm=08f3731ec630f8bd7eccc36067ab31e63fa8810ff8601c2ec29c707fb766574f&=&format=webp&quality=lossless&width=288&height=288";

const LABEL_EMOJIS = {
  Character: "<:covert_character:1456549443531837441>",
  Weapon: "<:covert_weapon:1456549509269291080>",
  "Demon Wedge": "<:covert_wedge:1456549544731873432>",
};

const REGION_EMOJI = "<:armoury_select:1456550229280161935>";

function formatMissions(missions, locale) {
  if (!missions || missions.length === 0) return t(locale, "embed.soonLabel");
  return missions
    .map((mission) => `> ${translateMission(locale, mission)}`)
    .join("\n");
}

export function buildNotificationPingEmbed({
  summary,
  notifyId,
  thumbnail = DEFAULT_THUMBNAIL,
  locale = "en",
}) {
  const embed = new EmbedBuilder()
    .setTitle(`${REGION_EMOJI} ${t(locale, "embed.notifyTitle")}`)
    .setThumbnail(thumbnail)
    .setColor(Math.floor(Math.random() * 0xffffff))
    .setTimestamp(new Date());

  const fields = summary.map((entry) => ({
    name: `${LABEL_EMOJIS[entry.label] ?? ""} ${translateCategory(
      locale,
      entry.label
    )}`,
    value: formatMissions(entry.missions, locale),
    inline: true,
  }));

  embed.setFields(fields);
  if (notifyId) {
    embed.setFooter({
      text: t(locale, "embed.notifyFooter", { id: notifyId }),
    });
  }

  return embed;
}

export function buildNotificationContentLine({
  regionKey,
  userId,
  userLabel,
  mentionUser = true,
  missions,
  categories,
  locale = "en",
}) {
  const regionLabel = translateRegion(locale, regionKey);
  const missionText = missions
    .map((mission) => translateMission(locale, mission))
    .join(", ");
  const categoryText = categories
    .map((category) => translateCategory(locale, category))
    .join(", ");
  const target =
    mentionUser ? `<@${userId}>` : userLabel ?? t(locale, "embed.youLabel");
  return `-# ${REGION_EMOJI}${regionLabel} | ${target} \n**${missionText}** ${t(
    locale,
    "embed.notifyIn"
  )} ${categoryText}`;
}
