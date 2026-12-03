<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-問題回報與支援-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**面向《二重螺旋》(Duet Night Abyss) 的整點委託密函即時看板與私訊訂閱機器人，專為低延遲多伺服器並發場景打造。**

[English](../README.md) · [简体中文](./README.zh-CN.md) · **繁體中文** · [日本語](./README.ja.md) · [한국어](./README.ko.md) · [Español](./README.es.md) · [Français](./README.fr.md) · [Русский](./README.ru.md)

[密函分類](#-密函分類) · [核心功能](#-核心功能) · [系統架構](#-系統架構) · [指令列表](#-指令列表) · [快速部署](#-快速部署)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> 密函分類

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="角色密函" /><br/>
      <strong>角色</strong><br/>
      <sub>整點委託關卡即時追蹤</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="武器密函" /><br/>
      <strong>武器</strong><br/>
      <sub>整點委託關卡即時追蹤</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="魔之楔密函" /><br/>
      <strong>魔之楔</strong><br/>
      <sub>整點委託關卡即時追蹤</sub>
    </td>
  </tr>
</table>

---

## ✨ 核心功能

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ 零漂移整點同步</strong><br/>
      每小時整點後 35-40 秒觸發抓取，並內建 15 秒舊快取自動複查，確保不推播上一小時的舊輪替。
    </td>
    <td width="50%">
      <strong>🔔 限流私訊推播與自動清理</strong><br/>
      依伺服器區域、密函分類與關卡精準匹配訂閱；私訊連續失敗 3 次自動自資料庫移除。
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Lunoloft Token 自動續期</strong><br/>
      支援 <code>refreshToken</code> 刷新機制、每 10 天主動續期、驗證失敗自動重試與擁有者告警通知。
    </td>
    <td width="50%">
      <strong>🌐 8 語系完整在地化</strong><br/>
      斜線指令與嵌入式面板完整支援 繁體中文、简体中文、EN、日本語、한국어、ES、FR、RU。
    </td>
  </tr>
</table>

---

## 🏗️ 系統架構

```mermaid
flowchart LR
    S["整點排程器 (+35-40s + 15s 複查)"] --> API["Lunoloft API 客戶端"]
    Auth["Token 自動續期 (refreshToken)"] --> API
    API --> Board["Webhook 看板更新 (200+ 伺服器)"]
    API --> Match["訂閱條件匹配引擎"]
    Match --> Queue["限流私訊發送佇列"]
    Queue -->|成功重置 / 連續失敗 3 次清理| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Webhook 自動接管**：冷啟動時自動認領頻道既有機器人 Webhook，避免重複建立。
- **高可靠發送佇列**：正確處理 Discord `50007` / `50278` 私訊封鎖錯誤，並在連續 3 次投遞失敗後自動清除無效訂閱。
- **區域整併支援**：完整支援 **ASIA / HMT / SEA**（整合為 `asia`）、**America** 與 **Europe**。

---

## 🎮 指令列表

| 指令 | 權限 | 說明 |
| :--- | :--- | :--- |
| `/dna commissions` | 所有人 | 僅自己可見，查詢當前最新委託密函 |
| `/dna notify_add` | 所有人 | 依區服、密函類型與關卡訂閱私訊提醒 |
| `/dna notify_list` | 所有人 | 查看全部啟用中的訂閱與 ID（超過 25 筆自動分頁） |
| `/dna notify_remove` | 所有人 | 依訂閱 ID 移除提醒 |
| `/dna language` | 所有人 | 設定個人回覆語言 |
| `/dna help` | 所有人 | 開啟說明中心與指令總覽 |
| `/dna set_channel` | 伺服器管理員 | 綁定並自動刷新即時委託密函看板 |
| `/dna refresh` | 機器人擁有者 | 立即強制更新所有看板與訂閱推播 |
| `/dna tp` | 機器人擁有者 | 手動執行一次私訊通知檢測 |
| `/dna token_status` | 機器人擁有者 | 檢視各區服 Token 時效、`refreshToken` 與 `devCode` 狀態 |

---

## 🚀 快速部署

```bash
# 1. 安裝相依套件（建議 Node.js 24+）
pnpm install

# 2. 設定環境變數
cp .env.example .env

# 3. 登入 Lunoloft 帳號（將 token 與 refreshToken 儲存在本地 data/region-tokens.json）
pnpm run token:login

# 4. 執行單元測試並啟動機器人
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Supabase 資料表結構（點擊展開）</strong></summary>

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
  <strong>問題回報與社群支援</strong><br/>
  發現 Bug 或有任何功能建議，歡迎加入 Discord 回報群：<a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>為 <strong>Duet Night Abyss</strong> 玩家社群打造 ❤️</sub>
</div>
