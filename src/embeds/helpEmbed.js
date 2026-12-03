import { EmbedBuilder } from "discord.js";
import { t } from "../i18n/index.js";

const HELP_ICON =
  "https://media.discordapp.net/attachments/1454700344109043863/1456551009567375493/FLjHxge.png?ex=6958c656&is=695774d6&hm=df3959233486a1a4683544214b267c57156307189d360e0778728619f215db93&=&format=webp&quality=lossless&width=288&height=288";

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
