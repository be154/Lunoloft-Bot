import { EmbedBuilder } from "discord.js";
import { config } from "../config.js";
import {
  t,
  translateCategory,
  translateMission,
  translateRegion,
} from "../i18n/index.js";

const MAX_FIELDS_PER_EMBED = 25;

function formatList(items, fallback, mapper) {
  if (!items || items.length === 0) return fallback;
  return items.map((item) => (mapper ? mapper(item) : item)).join(", ");
}

function createBaseEmbed(userTag, locale) {
  const embed = new EmbedBuilder()
    .setAuthor({
      name: config.embed.authorName,
      iconURL: config.embed.authorIcon,
      url: config.embed.authorUrl,
    })
    .setColor(config.embed.color)
    .setThumbnail(config.embed.thumbnail)
    .setFooter({ text: config.embed.footerText, iconURL: config.embed.footerIcon })
    .setTimestamp(new Date());

  embed.setTitle(t(locale, "embed.notifyListTitle"));
  if (userTag) {
    embed.setDescription(
      t(locale, "embed.notifyListDescription", { user: userTag })
    );
  }
  return embed;
}

export function buildNotificationListEmbeds(subscriptions, userTag, locale = "en") {
  const fields = subscriptions.map((sub) => ({
    name: `#${sub.id} • ${translateRegion(locale, sub.region)}`,
    value: [
      `${t(locale, "embed.notifyCategoryLabel")}: ${formatList(
        sub.categories,
        t(locale, "embed.allLabel"),
        (item) => translateCategory(locale, item)
      )}`,
      `${t(locale, "embed.notifyMissionLabel")}: ${formatList(
        sub.missions,
        t(locale, "embed.anyLabel"),
        (item) => translateMission(locale, item)
      )}`,
      `${t(locale, "embed.notifyDeliveryLabel")}: ${t(
        locale,
        "embed.notifyDeliveryDm"
      )}`,
    ].join("\n"),
    inline: false,
  }));

  const embeds = [];
  for (let i = 0; i < fields.length; i += MAX_FIELDS_PER_EMBED) {
    const embed = createBaseEmbed(userTag, locale);
    embed.setFields(fields.slice(i, i + MAX_FIELDS_PER_EMBED));
    embeds.push(embed);
  }
  return embeds.slice(0, 10);
}

export function buildNotificationListEmbed(subscriptions, userTag, locale = "en") {
  return buildNotificationListEmbeds(subscriptions, userTag, locale)[0];
}
