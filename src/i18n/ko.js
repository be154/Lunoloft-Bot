export const ko = {
  localeName: "한국어",
  commands: {
    helpTitle: "도움말 센터",
    helpDescription:
      "안녕하세요, 저는 Lunoloft입니다! 듀엣 나이트 어비스를 위한 다목적 디스코드 봇 입니다. \nBelow 이것들은 제가 가진 명령어 중 일부입니다. 추가 도움이 필요하시면 [지원 서버](https://discord.gg/bSwSRpKGxW) 에 가입해 주세요",
    helpFooter: "Meb @DNA Panel이 사랑으로 만들었습니다",
    helpSectionCommission: "의뢰 편지",
    helpSectionCommissionValue:
      "`/dna notify_add` - 의뢰 편지 알람 구독하기\n`/dna notify_remove` - ID로 알람 구독을 취소하기\n`/dna notify_list` - 알람 구독 목록보기\n`/dna set_channel` - **관리자**: 채널 알람 임베드 설정\n`/dna language` - 언어 설정",
    helpSectionProfile: "프로필 & 로드아웃",
    helpSectionProfileValue: "곧...",
  },
  responses: {
    guildOnly: "서버에서 이 명령어를 사용해 주세요.",
    manageServerRequired: "이 작업을 수행하려면 서버 관리 권한이 필요합니다.",
    ownerOnly: "소유자 전용 명령입니다.",
    channelInvalid: "메세지 채널 또는 공지 채널을 선택해 주세요.",
    refreshing: "새로 고침중...",
    refreshComplete: "새로 고침 완료",
    channelSet: "채널이 <#{{channelId}}>로 설정되었습니다. 임베드가 활성화되었습니다.",
    notifyChannelSet: "알림 채널이 <#{{channelId}}>로 설정되었습니다.",
    subscribed: "ID로 구독했습니다 {{id}}.",
    noSubscriptions: "아직 구독 중인 항목이 없습니다.",
    removed: "구독을 취소했습니다 {{id}}.",
    postFailed:
      "해당 채널에 게시물을 올릴 권한이 없습니다. 채널 보기, 메시지 보내기, 링크 삽입 권한을 부여해 주세요.",
    notFound: "찾을 수 없습니다.",
    languagePrompt:
      "팁: `/dna language` 명령어를 사용하여 언어를 설정하면 현지화된 대답을 받을 수 있습니다.",
    languageSet:
      "언어가 {{language}}로 설정되었습니다. 참고: Discord UI 언어는 별도이며 명령 레이블 번역을 제어합니다.",
    unknownCommand: "알 수 없는 명령입니다.",
  },
  options: {
    setChannel: {
      channelDesc: "게시할 채널",
      regionDesc: "단일 지역으로 제한 (선택 사항)",
      regionAll: "모든 지역",
    },
    notifyAdd: {
      regionDesc: "모니터링할 지역",
      categoryDesc: "모니터링할 카테고리",
      missionDesc: "미션 찾기",
      category2Desc: "모니터링할 두 번째 카테고리(선택 사항)",
      mission2Desc: "두 번째 미션 (선택 사항)",
      mission3Desc: "세 번째 미션 (선택 사항)",
      mission4Desc: "네 번째 미션 (선택 사항)",
      mission5Desc: "다섯 번째 미션 (선택 사항)",
    },
    notifyRemove: {
      idDesc: "구독 ID",
    },
    language: {
      languageDesc: "언어 선택",
    },
  },
  subcommands: {
    setChannel: {
      name: "set_channel",
      desc: "관리자: 채널 알람 임베드 설정하세요",
    },
    refresh: {
      name: "refresh",
      desc: "관리자: 지금 바로 새로 고침하세요",
    },
    notifyAdd: {
      name: "notify_add",
      desc: "의뢰 편지 알람 구독하기",
    },
    notifyList: {
      name: "notify_list",
      desc: "알람 구독 목록보기",
    },
    notifyRemove: {
      name: "notify_remove",
      desc: "ID로 알람 구독을 취소하기",
    },
    help: {
      name: "help",
      desc: "봇 도움말 정보 보기",
    },
    language: {
      name: "language",
      desc: "언어 설정",
    },
  },
  embed: {
    authorName: "Lunoloft - 의뢰 편지",
    notifyListTitle: "알람 구독",
    notifyListDescription: "{{user}}님의 구독",
    notifyTitle: "현재의 의뢰 편지",
    notifyFooter: "알림 ID: {{id}}",
    notifyDeliveryDm: "DM",
    notifyCategoryLabel: "분류",
    notifyMissionLabel: "미션",
    notifyDeliveryLabel: "Delivery",
    notifyIn: "in",
    youLabel: "You",
    allLabel: "All",
    anyLabel: "Any",
    soonLabel: "곧...",
    commissionHeader: "현재의 의뢰 편지",
    commissionCharacter: "캐릭터",
    commissionWeapon: "무기",
    commissionWedge: "악마의 쐐기",
    regionAsia: "ASIA",
    regionAmerica: "AMERICA",
    regionEurope: "EUROPE",
    regionHmt: "HMT",
    regionSea: "SEA",
  },
  missions: {
    Termination: "퇴치",
    Escort: "호위",
    Capture: "추격",
    Excavation: "탐사",
    Hedge: "생존",
    Exploration: "탐험",
    Mediation: "파괴",
    Expulsion: "격퇴",
    Dismantle: "해체",
    Defense: "방어",
    Defence: "방어",
    Relocation: "이주",
  },
};
