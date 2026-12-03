import { EmbedBuilder } from "discord.js";
import { config } from "../config.js";
import { t, translateCategory, translateMission } from "../i18n/index.js";

function formatList(items, fallback, mapper) {
  if (!items || items.length === 0) return fallback;
  return items.map((item) => (mapper ? mapper(item) : item)).join(", ");
}

export function buildNotificationListEmbed(subscriptions, userTag, locale = "en") {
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

  const fields = subscriptions.map((sub) => ({
    name: `#${sub.id} • ${sub.region.toUpperCase()}`,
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

  embed.setFields(fields);
  return embed;
}
