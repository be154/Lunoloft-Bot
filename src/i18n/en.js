export const en = {
  localeName: "English",
  commands: {
    helpTitle: "Help Center",
    helpDescription:
      "Hi, I'm Lunoloft! A multi-purpose Discord bot for Duet Night Abyss. \nBelow are some of my commands. For further help, join my [support server](https://discord.gg/WpzkRKFqA6).",
    helpFooter: "Made with love by Meb @DNA Panel",
    helpSectionCommission: "Covert Commission",
    helpSectionCommissionValue:
      "`/dna commissions` - View current covert commissions.\n`/dna notify_add` - Subscribe to commission notifications.\n`/dna notify_remove` - Remove a notification subscription by id.\n`/dna notify_list` - List your notification subscriptions.\n`/dna set_channel` - **Admin**: set channel for commission embed.\n`/dna language` - Set your language.",
    helpSectionProfile: "Profile & Loadout",
    helpSectionProfileValue: "soon...",
  },
  responses: {
    guildOnly: "Please use this command in a server.",
    manageServerRequired: "You need Manage Server permission to do this.",
    ownerOnly: "Owner-only command.",
    channelInvalid: "Please choose a text or announcement channel.",
    refreshing: "Refreshing...",
    refreshComplete: "Refresh complete.",
    refreshFailed: "Refresh failed. Please check bot logs.",
    tpSending: "Triggering DM notifications...",
    tpComplete: "DM notifications sent.",
    tpNoMatches: "No matching subscriptions found for current commissions.",
    tpFailed: "Failed to trigger DM notifications. Please check bot logs.",
    channelSet: "Channel set to <#{{channelId}}>. Embed is live.",
    notifyChannelSet: "Notification channel set to <#{{channelId}}>.",
    subscribed: "Subscribed with id {{id}}.",
    alreadySubscribed: "You already have an identical subscription (id {{id}}).",
    noSubscriptions: "You have no subscriptions yet.",
    removed: "Removed subscription {{id}}.",
    postFailed:
      "I don't have permission to post in that channel. Please grant View Channel, Send Messages, and Embed Links.",
    webhookMissingPerms:
      "Webhook not enabled. Please grant Manage Webhooks and rerun `/dna set_channel`.",
    notFound: "Not found.",
    languagePrompt:
      "Tip: set your language with `/dna language` to get localized responses.",
    languageSet:
      "Language set to {{language}}. Note: Discord UI language is separate and controls command label translations.",
    unknownCommand: "Unknown command.",
  },
  options: {
    setChannel: {
      channelDesc: "Channel to post in",
      regionDesc: "Limit to a single region (optional)",
      regionAll: "All regions",
    },
    notifyAdd: {
      regionDesc: "Region to monitor",
      categoryDesc: "Category to monitor",
      missionDesc: "Mission to match",
      category2Desc: "Second category to monitor (optional)",
      mission2Desc: "Second mission (optional)",
      mission3Desc: "Third mission (optional)",
      mission4Desc: "Fourth mission (optional)",
      mission5Desc: "Fifth mission (optional)",
    },
    notifyRemove: {
      idDesc: "Subscription id",
    },
    language: {
      languageDesc: "Select a language",
    },
    commissions: {
      regionDesc: "Filter by region (optional)",
    },
  },
  subcommands: {
    commissions: {
      name: "commissions",
      desc: "View current covert commissions",
    },
    tokenStatus: {
      name: "token_status",
      desc: "Owner: check region API token health and auto-refresh state",
    },
    setChannel: {
      name: "set_channel",
      desc: "Admin: set the channel for the commission embed",
    },
    refresh: {
      name: "refresh",
      desc: "Admin: force a refresh right now",
    },
    notifyAdd: {
      name: "notify_add",
      desc: "Subscribe to commission notifications",
    },
    notifyList: {
      name: "notify_list",
      desc: "List your notification subscriptions",
    },
    notifyRemove: {
      name: "notify_remove",
      desc: "Remove a notification subscription by id",
    },
    help: {
      name: "help",
      desc: "Show bot help information",
    },
    tp: {
      name: "tp",
      desc: "Owner: manually trigger DM notifications",
    },
    language: {
      name: "language",
      desc: "Set your language",
    },
  },
  embed: {
    authorName: "Lunoloft - Covert Commission",
    notifyListTitle: "Notification Subscriptions",
    notifyListDescription: "Subscriptions for {{user}}",
    notifyTitle: "Current Covert Commission",
    notifyFooter: "NotifyID: {{id}}",
    notifyDeliveryDm: "DM",
    notifyCategoryLabel: "Categories",
    notifyMissionLabel: "Missions",
    notifyDeliveryLabel: "Delivery",
    notifyIn: "in",
    youLabel: "You",
    allLabel: "All",
    anyLabel: "Any",
    soonLabel: "soon...",
    commissionHeader: "Current Covert Commission",
    commissionCharacter: "Character",
    commissionWeapon: "Weapon",
    commissionWedge: "Demon Wedge",
    regionAsia: "ASIA / HMT / SEA",
    regionAmerica: "AMERICA",
    regionEurope: "EUROPE",
  },
  missions: {
    Termination: "Termination",
    Escort: "Escort",
    Capture: "Capture",
    Excavation: "Excavation",
    Hedge: "Hedge",
    Exploration: "Exploration",
    Mediation: "Mediation",
    Expulsion: "Expulsion",
    Dismantle: "Dismantle",
    Defense: "Defense",
    Defence: "Defense",
    Relocation: "Relocation",
  },
};
