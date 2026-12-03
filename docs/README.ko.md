<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-피드백%20%26%20지원-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**《듀엣 나이트 어비스》(Duet Night Abyss) 매시간 '의뢰 편지' 실시간 보드 & 맞춤 DM 알림 Discord 봇.**

[English](../README.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md) · [日本語](./README.ja.md) · **한국어** · [Español](./README.es.md) · [Français](./README.fr.md) · [Русский](./README.ru.md)

[의뢰 분류](#-의뢰-분류) · [주요 기능](#-주요-기능) · [아키텍처](#-아키텍처) · [명령어](#-명령어) · [빠른 시작](#-빠른-시작)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> 의뢰 분류

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="캐릭터 의뢰 편지" /><br/>
      <strong>캐릭터</strong><br/>
      <sub>의뢰 편지 드롭 및 임무 추적</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="무기 의뢰 편지" /><br/>
      <strong>무기</strong><br/>
      <sub>의뢰 편지 드롭 및 임무 추적</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="악마의 쐐기 의뢰 편지" /><br/>
      <strong>악마의 쐐기</strong><br/>
      <sub>의뢰 편지 드롭 및 임무 추적</sub>
    </td>
  </tr>
</table>

---

## ✨ 주요 기능

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ 정각 기준 정확한 동기화</strong><br/>
      매시간 정각 35-40초 후에 조회하며 15초 후 이전 캐시 재확인으로 지난 시간 미션 전송을 방지합니다.
    </td>
    <td width="50%">
      <strong>🔔 속도 제한 DM 알림 &amp; 자동 정리</strong><br/>
      서버 지역, 카테고리, 임무 유형별 알림을 지원하며 연속 3회 전송 실패 시 DB에서 자동 삭제됩니다.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Lunoloft 토큰 자동 갱신</strong><br/>
      <code>refreshToken</code> 교환, 10일 주기 선제 갱신, 인증 오류 시 자동 재시도 및 관리자 DM 알림을 제공합니다.
    </td>
    <td width="50%">
      <strong>🌐 8개 언어 완벽 지원</strong><br/>
      한국어, EN, 简体中文, 繁體中文, 日本語, ES, FR, RU 슬래시 명령어 및 임베드 번역을 지원합니다.
    </td>
  </tr>
</table>

---

## 🏗️ 아키텍처

```mermaid
flowchart LR
    S["정각 스케줄러 (+35-40s + 15s 재확인)"] --> API["Lunoloft API 클라이언트"]
    Auth["토큰 자동 갱신 (refreshToken)"] --> API
    API --> Board["Webhook 임베드 업데이트 (200+ 서버)"]
    API --> Match["구독 매칭 엔진"]
    Match --> Queue["속도 제어 DM 큐"]
    Queue -->|성공 초기화 / 3회 연속 실패 시 정리| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Webhook 자동 회수**: 콜드 스타트 시 기존 채널의 봇 Webhook을 재사용해 중복 생성을 방지합니다.
- **안정적인 DM 큐**: Discord `50007` / `50278` DM 차단 오류를 처리하고 연속 3회 실패한 구독을 자동 정리합니다.
- **통합 지역 지원**: **ASIA / HMT / SEA** (`asia` 통합), **America**, **Europe** 지역을 추적합니다.

---

## 🎮 명령어

| 명령어 | 권한 | 설명 |
| :--- | :--- | :--- |
| `/dna commissions` | 전체 | 현재 의뢰 편지를 본인만 보이는 메시지로 조회 |
| `/dna notify_add` | 전체 | `region`, `category`, `mission` 조건으로 DM 알림 구독 |
| `/dna notify_list` | 전체 | 활성화된 구독 목록과 ID 조회 (25개 초과 시 자동 분할) |
| `/dna notify_remove` | 전체 | ID를 지정해 구독 알림 삭제 |
| `/dna language` | 전체 | 개인 응답 언어 변경 |
| `/dna help` | 전체 | 도움말 및 명령어 안내 열기 |
| `/dna set_channel` | 서버 관리자 | 채널에 자동 업데이트되는 의뢰 보드 고정 |
| `/dna refresh` | 봇 소유자 | 임베드 및 알림 즉시 새로고침 실행 |
| `/dna tp` | 봇 소유자 | DM 알림 전송 작업 수동 실행 |
| `/dna token_status` | 봇 소유자 | 지역별 토큰 경과 시간, `refreshToken`, `devCode` 상태 확인 |

---

## 🚀 빠른 시작

```bash
# 1. 의존성 설치 (Node.js 24+ 권장)
pnpm install

# 2. 환경 변수 설정
cp .env.example .env

# 3. Lunoloft 지역 계정 로그인 (data/region-tokens.json에 로컬 저장)
pnpm run token:login

# 4. 테스트 실행 및 봇 시작
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Supabase 스키마 (클릭하여 펼치기)</strong></summary>

```sql
create table if not exists guild_config (
  guild_id text primary key,
  channel_id text,
  message_id text,
  display_locale text,
  region_filter text
);

create table if not exists notification_channels (
  guild_id text primary key,
  channel_id text
);

create table if not exists notification_subscriptions (
  id bigserial primary key,
  guild_id text not null,
  user_id text not null,
  region text not null,
  categories jsonb not null default '[]'::jsonb,
  missions jsonb not null default '[]'::jsonb,
  last_notified_hash text,
  fail_count integer not null default 0,
  delivery text not null default 'dm'
);

create index if not exists idx_subs_guild on notification_subscriptions(guild_id);
create index if not exists idx_subs_user on notification_subscriptions(user_id);

create table if not exists user_prefs (
  user_id text primary key,
  language text not null
);
```

</details>

---

<div align="center">
  <img src="../assets/icons/lunoloft-mascot.png" width="48" alt="Lunoloft Mascot" /><br/>
  <strong>피드백 및 커뮤니티 지원</strong><br/>
  버그 제보나 기능 제안은 Discord 채널에서 남겨주세요: <a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>Built with ❤️ for the <strong>Duet Night Abyss</strong> community</sub>
</div>
