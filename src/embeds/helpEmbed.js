import { EmbedBuilder } from "discord.js";
import { t } from "../i18n/index.js";

const HELP_ICON =
  "https://raw.githubusercontent.com/be154/Lunoloft-Bot/main/assets/branding/bot-avatar.png";

export function buildHelpEmbed(locale = "en") {
  const embed = new EmbedBuilder()
    .setAuthor({ name: "Lunoloft", iconURL: HELP_ICON })
    .setTitle(t(locale, "commands.helpTitle"))
    .setDescription(t(locale, "commands.helpDescription"))
    .setThumbnail(HELP_ICON)
    .setFooter({ text: t(locale, "commands.helpFooter") })
    .setColor(16443873)
    .addFields(
      {
        name: t(locale, "commands.helpSectionCommission"),
        value: t(locale, "commands.helpSectionCommissionValue"),
        inline: false,
      },
      {
        name: t(locale, "commands.helpSectionProfile"),
        value: t(locale, "commands.helpSectionProfileValue"),
        inline: false,
      }
    );

  return embed;
}
