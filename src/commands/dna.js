import {
  ApplicationCommandOptionType,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
} from "discord.js";
import { buildNotificationListEmbed } from "../embeds/notificationListEmbed.js";
import { buildHelpEmbed } from "../embeds/helpEmbed.js";
import {
  t,
  getLocaleLabel,
  translateCategory,
  translateMission,
  translateRegion,
} from "../i18n/index.js";

const REGIONS = [
  { name: "Asia", value: "asia" },
  { name: "America", value: "america" },
  { name: "Europe", value: "europe" },
  { name: "HMT", value: "hmt" },
  { name: "SEA", value: "sea" },
];

const CATEGORIES = [
  { name: "Character", value: "Character" },
  { name: "Weapon", value: "Weapon" },
  { name: "Demon Wedge", value: "Demon Wedge" },
  { name: "All", value: "All" },
];

const MISSIONS = [
  { name: "Termination", value: "Termination" },
  { name: "Escort", value: "Escort" },
  { name: "Capture", value: "Capture" },
  { name: "Excavation", value: "Excavation" },
  { name: "Hedge", value: "Hedge" },
  { name: "Exploration", value: "Exploration" },
  { name: "Mediation", value: "Mediation" },
  { name: "Expulsion", value: "Expulsion" },
  { name: "Dismantle", value: "Dismantle" },
  { name: "Defense", value: "Defense" },
  { name: "Relocation", value: "Relocation" },
];

const LANGUAGE_CHOICES = [
  { name: "English", value: "en" },
  { name: "简体中文", value: "zh-Hans" },
  { name: "繁體中文", value: "zh-Hant" },
  { name: "日本語", value: "ja" },
  { name: "한국어", value: "ko" },
  { name: "Español", value: "es" },
  { name: "Français", value: "fr" },
  { name: "Русский", value: "ru" },
];

const LOCALES = ["zh-CN", "zh-TW", "ja", "ko", "es-ES", "fr", "ru"];

const DISCORD_LOCALE_MAP = {
  "zh-CN": "zh-Hans",
  "zh-TW": "zh-Hant",
  ja: "ja",
  ko: "ko",
  "es-ES": "es",
  fr: "fr",
  ru: "ru",
};

function localizedNames(key) {
  return Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      t(DISCORD_LOCALE_MAP[locale] ?? locale, key),
    ]),
  );
}

function localizedDescriptions(key) {
  return Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      t(DISCORD_LOCALE_MAP[locale] ?? locale, key),
    ]),
  );
}

function localizedChoiceName(key) {
  return Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      t(DISCORD_LOCALE_MAP[locale] ?? locale, key),
    ]),
  );
}

function localizeChoices(choices, translateFn) {
  return choices.map((choice) => ({
    ...choice,
    nameLocalizations: Object.fromEntries(
      LOCALES.map((locale) => [
        locale,
        translateFn(DISCORD_LOCALE_MAP[locale] ?? locale, choice.value),
      ]),
    ),
  }));
}

function uniqueList(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

const SET_CHANNEL_REGION_CHOICES = [
  {
    name: "All regions",
    value: "all",
    nameLocalizations: localizedChoiceName("options.setChannel.regionAll"),
  },
  ...localizeChoices(REGIONS, translateRegion),
];

async function maybePromptLanguage(interaction, locale, shouldPrompt) {
  if (!shouldPrompt) return;
  await interaction.followUp({
    content: t(locale, "responses.languagePrompt"),
    flags: MessageFlags.Ephemeral,
  });
}

async function safeDeferReply(interaction) {
  if (interaction.deferred || interaction.replied) return true;
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return true;
  } catch (error) {
    if (error?.code === 10062) {
      console.warn(
        `Interaction expired before deferReply: id=${interaction.id}`,
      );
      return false;
    }
    if (error?.code === 40060) {
      console.warn(
        `Interaction already acknowledged before deferReply: id=${interaction.id}`,
      );
      return false;
    }
    throw error;
  }
}

export const dnaCommand = {
  name: "dna",
  description: "Duet Night Abyss commissions",
  options: [
    {
      name: "set_channel",
      description: "Admin: set the channel for the commission embed",
      nameLocalizations: localizedNames("subcommands.setChannel.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.setChannel.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "channel",
          description: "Channel to post in",
          descriptionLocalizations: localizedDescriptions(
            "options.setChannel.channelDesc",
          ),
          type: ApplicationCommandOptionType.Channel,
          required: false,
        },
        {
          name: "region",
          description: "Limit to a single region (optional)",
          descriptionLocalizations: localizedDescriptions(
            "options.setChannel.regionDesc",
          ),
          type: ApplicationCommandOptionType.String,
          required: false,
          choices: SET_CHANNEL_REGION_CHOICES,
        },
      ],
    },
    {
      name: "refresh",
      description: "Admin: force a refresh right now",
      nameLocalizations: localizedNames("subcommands.refresh.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.refresh.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "notify_add",
      description: "Subscribe to commission notifications",
      nameLocalizations: localizedNames("subcommands.notifyAdd.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.notifyAdd.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "region",
          description: "Region to monitor",
          type: ApplicationCommandOptionType.String,
          required: true,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.regionDesc",
          ),
          choices: localizeChoices(REGIONS, translateRegion),
        },
        {
          name: "category",
          description: "Category to monitor",
          type: ApplicationCommandOptionType.String,
          required: true,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.categoryDesc",
          ),
          choices: localizeChoices(CATEGORIES, translateCategory),
        },
        {
          name: "mission",
          description: "Mission to match",
          type: ApplicationCommandOptionType.String,
          required: true,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.missionDesc",
          ),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "category2",
          description: "Second category to monitor (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.category2Desc",
          ),
          choices: localizeChoices(CATEGORIES, translateCategory),
        },
        {
          name: "mission2",
          description: "Second mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.mission2Desc",
          ),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission3",
          description: "Third mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.mission3Desc",
          ),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission4",
          description: "Fourth mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.mission4Desc",
          ),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission5",
          description: "Fifth mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedDescriptions(
            "options.notifyAdd.mission5Desc",
          ),
          choices: localizeChoices(MISSIONS, translateMission),
        },
      ],
    },
    {
      name: "notify_list",
      description: "List your notification subscriptions",
      nameLocalizations: localizedNames("subcommands.notifyList.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.notifyList.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "notify_remove",
      description: "Remove a notification subscription by id",
      nameLocalizations: localizedNames("subcommands.notifyRemove.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.notifyRemove.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "id",
          description: "Subscription id",
          descriptionLocalizations: localizedDescriptions(
            "options.notifyRemove.idDesc",
          ),
          type: ApplicationCommandOptionType.Integer,
          required: true,
        },
      ],
    },
    {
      name: "help",
      description: "Show bot help information",
      nameLocalizations: localizedNames("subcommands.help.name"),
      descriptionLocalizations: localizedDescriptions("subcommands.help.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "tp",
      description: "Owner: manually trigger DM notifications",
      nameLocalizations: localizedNames("subcommands.tp.name"),
      descriptionLocalizations: localizedDescriptions("subcommands.tp.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "language",
      description: "Set your language",
      nameLocalizations: localizedNames("subcommands.language.name"),
      descriptionLocalizations: localizedDescriptions(
        "subcommands.language.desc",
      ),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "language",
          description: "Select a language",
          descriptionLocalizations: localizedDescriptions(
            "options.language.languageDesc",
          ),
          type: ApplicationCommandOptionType.String,
          required: true,
          choices: LANGUAGE_CHOICES,
        },
      ],
    },
  ],
};

export async function handleDnaCommand(interaction, ctx) {
  const subcommand = interaction.options.getSubcommand();
  if (!interaction.guildId) {
    if (
      subcommand === "notify_add" ||
      subcommand === "notify_list" ||
      subcommand === "notify_remove" ||
      subcommand === "language" ||
      subcommand === "help"
    ) {
      const locale = await ctx.getUserLocale(interaction.user.id);
      const shouldPrompt =
        subcommand !== "language" &&
        (await ctx.shouldPromptLanguage(interaction.user.id));
      if (!(await safeDeferReply(interaction))) return;
      if (subcommand === "notify_add") {
        const region = interaction.options.getString("region", true);
        const category = interaction.options.getString("category", true);
        const category2 = interaction.options.getString("category2", false);
        const mission = interaction.options.getString("mission", true);
        const mission2 = interaction.options.getString("mission2", false);
        const mission3 = interaction.options.getString("mission3", false);
        const mission4 = interaction.options.getString("mission4", false);
        const mission5 = interaction.options.getString("mission5", false);
        const categories = uniqueList([category, category2]);
        const missions = uniqueList([
          mission,
          mission2,
          mission3,
          mission4,
          mission5,
        ]);
        const subscription = await ctx.addSubscription({
          guildId: "dm",
          userId: interaction.user.id,
          region,
          categories,
          missions,
          delivery: "dm",
        });
        await interaction.editReply({
          content: t(locale, "responses.subscribed", { id: subscription.id }),
        });
        await maybePromptLanguage(interaction, locale, shouldPrompt);
        return;
      }

      if (subcommand === "notify_list") {
        const subs = await ctx.listSubscriptionsForUser(interaction.user.id);
        if (subs.length === 0) {
          await interaction.editReply({
            content: t(locale, "responses.noSubscriptions"),
          });
          return;
        }
        const embed = buildNotificationListEmbed(
          subs,
          interaction.user?.tag ?? null,
          locale,
        );
        await interaction.editReply({ embeds: [embed] });
        await maybePromptLanguage(interaction, locale, shouldPrompt);
        return;
      }

      if (subcommand === "notify_remove") {
        const id = interaction.options.getInteger("id", true);
        const removed = await ctx.removeSubscriptionForUser(
          interaction.user.id,
          id,
        );
        await interaction.editReply({
          content: removed
            ? t(locale, "responses.removed", { id })
            : t(locale, "responses.notFound"),
        });
        await maybePromptLanguage(interaction, locale, shouldPrompt);
        return;
      }

      if (subcommand === "language") {
        const language = interaction.options.getString("language", true);
        await ctx.setUserLocale(interaction.user.id, language);
        await interaction.editReply({
          content: t(language, "responses.languageSet", {
            language: getLocaleLabel(language),
          }),
        });
        return;
      }

      if (subcommand === "help") {
        await interaction.editReply({ embeds: [buildHelpEmbed(locale)] });
        await maybePromptLanguage(interaction, locale, shouldPrompt);
        return;
      }
    }
    await interaction.reply({
      content: t(ctx.defaultLocale, "responses.guildOnly"),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const locale = await ctx.getUserLocale(interaction.user.id);
  const shouldPrompt =
    subcommand !== "language" &&
    (await ctx.shouldPromptLanguage(interaction.user.id));
  if (!(await safeDeferReply(interaction))) return;

  if (subcommand === "set_channel") {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.editReply({
        content: t(locale, "responses.manageServerRequired"),
      });
      return;
    }

    const channel =
      interaction.options.getChannel("channel") ?? interaction.channel;
    const regionOption = interaction.options.getString("region", false);
    const regionFilter =
      regionOption && regionOption !== "all" ? regionOption : null;
    if (
      !channel ||
      !(
        channel.type === ChannelType.GuildText ||
        channel.type === ChannelType.GuildAnnouncement
      )
    ) {
      await interaction.editReply({
        content: t(locale, "responses.channelInvalid"),
      });
      return;
    }

    await ctx.setGuildChannel(
      interaction.guildId,
      channel.id,
      locale,
      regionFilter,
    );
    const embed = await ctx.refreshAndBuildEmbed(locale, regionFilter);
    let message = null;
    let webhookStatus = null;
    try {
      const result = await ctx.postOrUpdateEmbed(
        interaction.guildId,
        channel.id,
        embed,
      );
      message = result.message;
      webhookStatus = result.webhookStatus;
    } catch (error) {
      if (error?.message === "Channel not found or unsupported.") {
        await interaction.editReply({
          content: t(locale, "responses.channelInvalid"),
        });
        return;
      }
      throw error;
    }
    if (!message) {
      await interaction.editReply({
        content: t(locale, "responses.postFailed"),
      });
      return;
    }
    await ctx.setGuildMessage(
      interaction.guildId,
      channel.id,
      message.id,
      locale,
      regionFilter,
    );

    const baseMessage = t(locale, "responses.channelSet", {
      channelId: channel.id,
    });
    const hint =
      webhookStatus === "missing_perms"
        ? `\n${t(locale, "responses.webhookMissingPerms")}`
        : "";
    await interaction.editReply({ content: `${baseMessage}${hint}` });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "refresh") {
    if (!ctx.isOwner(interaction.user.id)) {
      await interaction.editReply({
        content: t(locale, "responses.ownerOnly"),
      });
      return;
    }
    await interaction.editReply({ content: t(locale, "responses.refreshing") });
    await ctx.updateAllEmbeds();
    await interaction.editReply({
      content: t(locale, "responses.refreshComplete"),
    });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "tp") {
    if (!ctx.isOwner(interaction.user.id)) {
      await interaction.editReply({
        content: t(locale, "responses.ownerOnly"),
      });
      return;
    }
    await interaction.editReply({ content: t(locale, "responses.tpSending") });
    const regionSummaries = await ctx.fetchAllRegions();
    await ctx.runNotifications(regionSummaries, { ignoreLastNotified: true });
    await interaction.editReply({ content: t(locale, "responses.tpComplete") });
    return;
  }

  if (subcommand === "notify_add") {
    const region = interaction.options.getString("region", true);
    const category = interaction.options.getString("category", true);
    const category2 = interaction.options.getString("category2", false);
    const mission = interaction.options.getString("mission", true);
    const mission2 = interaction.options.getString("mission2", false);
    const mission3 = interaction.options.getString("mission3", false);
    const mission4 = interaction.options.getString("mission4", false);
    const mission5 = interaction.options.getString("mission5", false);
    const categories = uniqueList([category, category2]);
    const missions = uniqueList([
      mission,
      mission2,
      mission3,
      mission4,
      mission5,
    ]);
    const subscription = await ctx.addSubscription({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      region,
      categories,
      missions,
      delivery: "dm",
    });

    await interaction.editReply({
      content: t(locale, "responses.subscribed", { id: subscription.id }),
    });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "notify_list") {
    const subs = await ctx.listSubscriptions(
      interaction.guildId,
      interaction.user.id,
    );
    if (subs.length === 0) {
      await interaction.editReply({
        content: t(locale, "responses.noSubscriptions"),
      });
      return;
    }
    const embed = buildNotificationListEmbed(
      subs,
      interaction.user?.tag ?? null,
      locale,
    );
    await interaction.editReply({ embeds: [embed] });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "notify_remove") {
    const id = interaction.options.getInteger("id", true);
    const removed = await ctx.removeSubscription(
      interaction.guildId,
      interaction.user.id,
      id,
    );
    await interaction.editReply({
      content: removed
        ? t(locale, "responses.removed", { id })
        : t(locale, "responses.notFound"),
    });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "help") {
    await interaction.editReply({ embeds: [buildHelpEmbed(locale)] });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

  if (subcommand === "language") {
    const language = interaction.options.getString("language", true);
    await ctx.setUserLocale(interaction.user.id, language);
    await interaction.editReply({
      content: t(language, "responses.languageSet", {
        language: getLocaleLabel(language),
      }),
    });
    return;
  }

  await interaction.editReply({
    content: t(locale, "responses.unknownCommand"),
  });
}
