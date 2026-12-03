export const jp = {
  localeName: "日本語",
  commands: {
    helpTitle: "ヘルプセンター",
    helpDescription:
      "こんにちは、ルノロフトです！「デュエットナイトアビス」向けの多機能Discordボットです。\n以下はコマンド一覧です。詳細なサポートは[サポートサーバー](https://discord.gg/bSwSRpKGxW)に参加してください。",
    helpFooter: "DNA PanelのMebが愛を込めて作成",
    helpSectionCommission: "依頼密書",
    helpSectionCommissionValue:
      "`/dna notify_add` - 依頼通知を購読します。\n`/dna notify_remove` - ID指定で通知を解除します。\n`/dna notify_list` - 通知の購読一覧を表示します。\n`/dna set_channel` - **管理者**: 依頼パネルの投稿先を設定します。\n`/dna language` - 言語を設定します。",
    helpSectionProfile: "プロフィール＆ロードアウト",
    helpSectionProfileValue: "準備中...",
  },
  responses: {
    guildOnly: "このコマンドはサーバー内で使用してください。",
    manageServerRequired: "この操作には「サーバー管理」権限が必要です。",
    ownerOnly: "オーナー専用コマンドです。",
    channelInvalid:
      "テキストチャンネルまたはアナウンスチャンネルを選択してください。",
    refreshing: "更新中...",
    refreshComplete: "更新が完了しました。",
    channelSet:
      "チャンネルを <#{{channelId}}> に設定しました。埋め込みは有効です。",
    notifyChannelSet: "通知チャンネルを <#{{channelId}}> に設定しました。",
    subscribed: "ID {{id}} を購読しました。",
    noSubscriptions: "現在、購読はありません。",
    removed: "ID {{id}} の購読を解除しました。",
    postFailed:
      "そのチャンネルに投稿する権限がありません。「チャンネルを表示」「メッセージを送信」「埋め込みリンク」の権限を付与してください。",
    notFound: "見つかりませんでした。",
    languagePrompt:
      "ヒント: `/dna language` で言語を設定すると、ローカライズされた応答が受け取れます。",
    languageSet:
      "言語を {{language}} に設定しました。DiscordのUI言語は別設定で、コマンド表示に影響します。",
    unknownCommand: "不明なコマンドです。",
  },
  options: {
    setChannel: {
      channelDesc: "投稿先チャンネル",
      regionDesc: "地域を指定（任意）",
      regionAll: "すべての地域",
    },
    notifyAdd: {
      regionDesc: "監視する地域",
      categoryDesc: "監視するカテゴリ",
      missionDesc: "監視するミッション",
      category2Desc: "2つ目のカテゴリ（任意）",
      mission2Desc: "2つ目のミッション（任意）",
      mission3Desc: "3つ目のミッション（任意）",
      mission4Desc: "4つ目のミッション（任意）",
      mission5Desc: "5つ目のミッション（任意）",
    },
    notifyRemove: {
      idDesc: "購読ID",
    },
    language: {
      languageDesc: "言語を選択",
    },
  },
  subcommands: {
    setChannel: {
      name: "チャンネル設定",
      desc: "管理者: 依頼パネルの投稿先を設定します",
    },
    refresh: {
      name: "更新",
      desc: "管理者: 今すぐ更新します",
    },
    notifyAdd: {
      name: "通知追加",
      desc: "依頼通知を購読します",
    },
    notifyList: {
      name: "通知一覧",
      desc: "通知の購読一覧を表示します",
    },
    notifyRemove: {
      name: "通知解除",
      desc: "ID指定で通知を解除します",
    },
    help: {
      name: "ヘルプ",
      desc: "ボットのヘルプ情報を表示します",
    },
    language: {
      name: "言語",
      desc: "言語を設定します",
    },
  },
  embed: {
    authorName: "Lunoloft - 依頼密書",
    notifyListTitle: "通知の購読",
    notifyListDescription: "{{user}} の購読一覧",
    notifyTitle: "現在の依頼密書",
    notifyFooter: "通知ID: {{id}}",
    notifyDeliveryDm: "DM",
    notifyCategoryLabel: "カテゴリ",
    notifyMissionLabel: "ミッション",
    notifyDeliveryLabel: "通知方法",
    notifyIn: "で",
    youLabel: "あなた",
    allLabel: "すべて",
    anyLabel: "任意",
    soonLabel: "まもなく...",
    commissionHeader: "現在の依頼密書",
    commissionCharacter: "キャラクター",
    commissionWeapon: "武器",
    commissionWedge: "魔の楔",
    regionAsia: "ASIA",
    regionAmerica: "AMERICA",
    regionEurope: "EUROPE",
    regionHmt: "HMT",
    regionSea: "SEA",
  },
  missions: {
    Termination: "駆逐",
    Escort: "護送",
    Capture: "捕縛",
    Excavation: "地形探査∞",
    Hedge: "サバイバル",
    Exploration: "探検∞",
    Mediation: "爆弾処理",
    Expulsion: "退治",
    Dismantle: "解体",
    Defense: "ガード∞",
    Defence: "ガード∞",
    Relocation: "移動",
  },
};
