import {
  ApplicationCommandOptionType,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
} from "discord.js";
import { ACTIVE_REGIONS, normalizeRegionKey } from "../regions.js";
import { buildNotificationListEmbeds } from "../embeds/notificationListEmbed.js";
import { buildHelpEmbed } from "../embeds/helpEmbed.js";
import {
  t,
  getLocaleLabel,
  translateCategory,
  translateMission,
  translateRegion,
} from "../i18n/index.js";

const REGIONS = ACTIVE_REGIONS.map((value) => ({
  name:
    value === "asia"
      ? "ASIA / HMT / SEA"
      : value.charAt(0).toUpperCase() + value.slice(1),
  value,
}));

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

function localizedMap(key) {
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

function normalizeCategoriesInput(rawCategories) {
  const unique = uniqueList(rawCategories);
  if (unique.includes("All") || unique.length === 0) {
    return ["All"];
  }
  return unique.sort();
}

function normalizeMissionsInput(rawMissions) {
  const filtered = uniqueList(rawMissions).filter(
    (m) => m.toLowerCase() !== "any",
  );
  return filtered.sort();
}

function sameSubscription(a, b) {
  const normCat = (list) =>
    normalizeCategoriesInput(Array.isArray(list) ? list : []);
  const normMis = (list) =>
    normalizeMissionsInput(Array.isArray(list) ? list : []);
  return (
    normalizeRegionKey(a.region) === normalizeRegionKey(b.region) &&
    JSON.stringify(normCat(a.categories)) ===
      JSON.stringify(normCat(b.categories)) &&
    JSON.stringify(normMis(a.missions)) === JSON.stringify(normMis(b.missions))
  );
}

const SET_CHANNEL_REGION_CHOICES = [
  {
    name: "All regions",
    value: "all",
    nameLocalizations: localizedMap("options.setChannel.regionAll"),
  },
  ...localizeChoices(REGIONS, translateRegion),
];

const NOTIFY_MISSION_CHOICES = [
  {
    name: "Any",
    value: "Any",
    nameLocalizations: localizedMap("embed.anyLabel"),
  },
  ...localizeChoices(MISSIONS, translateMission),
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
      name: "commissions",
      description: "View current covert commissions",
      nameLocalizations: localizedMap("subcommands.commissions.name"),
      descriptionLocalizations: localizedMap("subcommands.commissions.desc"),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "region",
          description: "Filter by region (optional)",
          descriptionLocalizations: localizedMap("options.commissions.regionDesc"),
          type: ApplicationCommandOptionType.String,
          required: false,
          choices: SET_CHANNEL_REGION_CHOICES,
        },
      ],
    },
    {
      name: "set_channel",
      description: "Admin: set the channel for the commission embed",
      nameLocalizations: localizedMap("subcommands.setChannel.name"),
      descriptionLocalizations: localizedMap("subcommands.setChannel.desc"),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "channel",
          description: "Channel to post in",
          descriptionLocalizations: localizedMap("options.setChannel.channelDesc"),
          type: ApplicationCommandOptionType.Channel,
          required: false,
        },
        {
          name: "region",
          description: "Limit to a single region (optional)",
          descriptionLocalizations: localizedMap("options.setChannel.regionDesc"),
          type: ApplicationCommandOptionType.String,
          required: false,
          choices: SET_CHANNEL_REGION_CHOICES,
        },
      ],
    },
    {
      name: "refresh",
      description: "Owner: force a refresh right now",
      nameLocalizations: localizedMap("subcommands.refresh.name"),
      descriptionLocalizations: localizedMap("subcommands.refresh.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "notify_add",
      description: "Subscribe to commission notifications",
      nameLocalizations: localizedMap("subcommands.notifyAdd.name"),
      descriptionLocalizations: localizedMap("subcommands.notifyAdd.desc"),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "region",
          description: "Region to monitor",
          type: ApplicationCommandOptionType.String,
          required: true,
          descriptionLocalizations: localizedMap("options.notifyAdd.regionDesc"),
          choices: localizeChoices(REGIONS, translateRegion),
        },
        {
          name: "category",
          description: "Category to monitor",
          type: ApplicationCommandOptionType.String,
          required: true,
          descriptionLocalizations: localizedMap("options.notifyAdd.categoryDesc"),
          choices: localizeChoices(CATEGORIES, translateCategory),
        },
        {
          name: "mission",
          description: "Mission to match (leave empty or choose Any for all)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.missionDesc"),
          choices: NOTIFY_MISSION_CHOICES,
        },
        {
          name: "category2",
          description: "Second category to monitor (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.category2Desc"),
          choices: localizeChoices(CATEGORIES, translateCategory),
        },
        {
          name: "mission2",
          description: "Second mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.mission2Desc"),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission3",
          description: "Third mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.mission3Desc"),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission4",
          description: "Fourth mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.mission4Desc"),
          choices: localizeChoices(MISSIONS, translateMission),
        },
        {
          name: "mission5",
          description: "Fifth mission (optional)",
          type: ApplicationCommandOptionType.String,
          required: false,
          descriptionLocalizations: localizedMap("options.notifyAdd.mission5Desc"),
          choices: localizeChoices(MISSIONS, translateMission),
        },
      ],
    },
    {
      name: "notify_list",
      description: "List your notification subscriptions",
      nameLocalizations: localizedMap("subcommands.notifyList.name"),
      descriptionLocalizations: localizedMap("subcommands.notifyList.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "notify_remove",
      description: "Remove a notification subscription by id",
      nameLocalizations: localizedMap("subcommands.notifyRemove.name"),
      descriptionLocalizations: localizedMap("subcommands.notifyRemove.desc"),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "id",
          description: "Subscription id",
          descriptionLocalizations: localizedMap("options.notifyRemove.idDesc"),
          type: ApplicationCommandOptionType.Integer,
          required: true,
        },
      ],
    },
    {
      name: "help",
      description: "Show bot help information",
      nameLocalizations: localizedMap("subcommands.help.name"),
      descriptionLocalizations: localizedMap("subcommands.help.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "tp",
      description: "Owner: manually trigger DM notifications",
      nameLocalizations: localizedMap("subcommands.tp.name"),
      descriptionLocalizations: localizedMap("subcommands.tp.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "token_status",
      description: "Owner: check region API token health and auto-refresh state",
      nameLocalizations: localizedMap("subcommands.tokenStatus.name"),
      descriptionLocalizations: localizedMap("subcommands.tokenStatus.desc"),
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "language",
      description: "Set your language",
      nameLocalizations: localizedMap("subcommands.language.name"),
      descriptionLocalizations: localizedMap("subcommands.language.desc"),
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "language",
          description: "Select a language",
          descriptionLocalizations: localizedMap("options.language.languageDesc"),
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
  const locale = await ctx.getUserLocale(interaction.user.id);

  if (subcommand === "set_channel" && !interaction.guildId) {
    await interaction.reply({
      content: t(locale || ctx.defaultLocale, "responses.guildOnly"),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const shouldPrompt =
    subcommand !== "language" &&
    (await ctx.shouldPromptLanguage(interaction.user.id));

  if (!(await safeDeferReply(interaction))) return;

  if (subcommand === "commissions") {
    const regionOption = interaction.options.getString("region", false);
    const regionFilter =
      regionOption && regionOption !== "all"
        ? normalizeRegionKey(regionOption)
        : null;
    const embed = await ctx.buildCommissionsEmbedForCommand(locale, regionFilter);
    await interaction.editReply({ embeds: [embed] });
    await maybePromptLanguage(interaction, locale, shouldPrompt);
    return;
  }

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
      regionOption && regionOption !== "all"
        ? normalizeRegionKey(regionOption)
        : null;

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

    if (ctx.checkChannelAccess) {
      const access = await ctx.checkChannelAccess(channel);
      if (!access.ok) {
        await interaction.editReply({
          content: t(
            locale,
            access.reason === "missing_perms"
              ? "responses.postFailed"
              : "responses.channelInvalid",
          ),
        });
        return;
      }
    }

    await ctx.setGuildChannel(
      interaction.guildId,
      channel.id,
      locale,
      regionFilter,
    );
    const embed = await ctx.refreshAndBuildEmbed(locale, regionFilter);
    const result = await ctx.postOrUpdateEmbed(
      interaction.guildId,
      channel.id,
      embed,
      null,
    );

    if (!result.message) {
      await interaction.editReply({
        content: t(
          locale,
          result.reason === "channel_not_found"
            ? "responses.channelInvalid"
            : "responses.postFailed",
        ),
      });
      return;
    }

    await ctx.setGuildMessage(
      interaction.guildId,
      channel.id,
      result.message.id,
      locale,
      regionFilter,
    );

    const baseMessage = t(locale, "responses.channelSet", {
      channelId: channel.id,
    });
    const hint =
      result.webhookStatus === "missing_perms"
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
    try {
      await ctx.updateAllEmbeds({ source: "manual" });
      await interaction.editReply({
        content: t(locale, "responses.refreshComplete"),
      });
      await maybePromptLanguage(interaction, locale, shouldPrompt);
    } catch (error) {
      console.error("[Command] /dna refresh failed:", error);
      await interaction.editReply({
        content: t(locale, "responses.refreshFailed"),
      });
    }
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
    try {
      const regionSummaries = await ctx.fetchAllRegions();
      const result = await ctx.runNotifications(regionSummaries, {
        ignoreLastNotified: true,
      });
      const replyKey =
        result && result.matchedCount === 0
          ? "responses.tpNoMatches"
          : "responses.tpComplete";
      await interaction.editReply({ content: t(locale, replyKey) });
    } catch (error) {
      console.error("[Command] /dna tp failed:", error);
      await interaction.editReply({
        content: t(locale, "responses.tpFailed"),
      });
    }
    return;
  }

  if (subcommand === "token_status") {
    if (!ctx.isOwner(interaction.user.id)) {
      await interaction.editReply({
        content: t(locale, "responses.ownerOnly"),
      });
      return;
    }
    const rows = ctx.getTokenStatusReport ? ctx.getTokenStatusReport() : [];
    const lines = rows.map((r) => {
      const tokenState = r.hasToken ? "OK" : "MISSING";
      const refreshState = r.hasRefreshToken ? "auto-refresh ON" : "NO refreshToken";
      const age = r.ageDays !== null ? `${r.ageDays}d old` : "unknown age";
      return `- **${translateRegion(locale, r.region)}**: token=${tokenState}, ${refreshState}, ${age}`;
    });
    await interaction.editReply({
      content: lines.length > 0 ? lines.join("\n") : "No region tokens loaded.",
    });
    return;
  }

  if (subcommand === "notify_add") {
    const rawRegion = interaction.options.getString("region", true);
    const region = normalizeRegionKey(rawRegion) ?? rawRegion;
    const category = interaction.options.getString("category", true);
    const category2 = interaction.options.getString("category2", false);
    const mission = interaction.options.getString("mission", false);
    const mission2 = interaction.options.getString("mission2", false);
    const mission3 = interaction.options.getString("mission3", false);
    const mission4 = interaction.options.getString("mission4", false);
    const mission5 = interaction.options.getString("mission5", false);

    const categories = normalizeCategoriesInput([category, category2]);
    const missions = normalizeMissionsInput([
      mission,
      mission2,
      mission3,
      mission4,
      mission5,
    ]);

    const existing = await ctx.listSubscriptionsForUser(interaction.user.id);
    const duplicate = existing.find((sub) =>
      sameSubscription(sub, { region, categories, missions }),
    );
    if (duplicate) {
      await interaction.editReply({
        content: t(locale, "responses.alreadySubscribed", { id: duplicate.id }),
      });
      await maybePromptLanguage(interaction, locale, shouldPrompt);
      return;
    }

    const subscription = await ctx.addSubscription({
      guildId: interaction.guildId ?? "dm",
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
    const embeds = buildNotificationListEmbeds(
      subs,
      interaction.user?.tag ?? null,
      locale,
    );
    await interaction.editReply({ embeds });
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
