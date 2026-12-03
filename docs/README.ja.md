<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-フィードバック%20%26%20サポート-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**『デュエットナイトアビス』(Duet Night Abyss) 向けの毎時「依頼密書」リアルタイムボード & 個別 DM 通知 Discord Bot。**

[English](../README.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md) · **日本語** · [한국어](./README.ko.md) · [Español](./README.es.md) · [Français](./README.fr.md) · [Русский](./README.ru.md)

[対応密書](#-対応密書) · [主な機能](#-主な機能) · [システム構成](#-システム構成) · [コマンド一覧](#-コマンド一覧) · [クイックスタート](#-クイックスタート)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> 対応密書

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="キャラクター依頼密書" /><br/>
      <strong>キャラクター</strong><br/>
      <sub>密書ドロップ &amp; 作戦種類を自動取得</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="武器依頼密書" /><br/>
      <strong>武器</strong><br/>
      <sub>密書ドロップ &amp; 作戦種類を自動取得</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="魔の楔依頼密書" /><br/>
      <strong>魔の楔</strong><br/>
      <sub>密書ドロップ &amp; 作戦種類を自動取得</sub>
    </td>
  </tr>
</table>

---

## ✨ 主な機能

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ 正確な毎時更新スケジューラ</strong><br/>
      毎時 35〜40 秒後に取得し、15 秒後のキャッシュ再確認により前時間の古いローテーション送信を防ぎます。
    </td>
    <td width="50%">
      <strong>🔔 レート制限対応 DM 通知 &amp; 自動整理</strong><br/>
      リージョン・密書カテゴリ・作戦名で通知登録でき、DM 送信が 3 回連続失敗した登録は DB から自動削除されます。
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Lunoloft トークン自動更新</strong><br/>
      <code>refreshToken</code> による自動更新、10 日周期の先読み更新、認証エラー時リトライおよび管理者通知に対応。
    </td>
    <td width="50%">
      <strong>🌐 8 言語ローカライズ</strong><br/>
      スラッシュコマンド・Embed 表示を 日本語 / EN / 简体中文 / 繁體中文 / 한국어 / ES / FR / RU で完全対応。
    </td>
  </tr>
</table>

---

## 🏗️ システム構成

```mermaid
flowchart LR
    S["毎時スケジューラ (+35-40s + 15s 再確認)"] --> API["Lunoloft API クライアント"]
    Auth["Token 自動更新 (refreshToken)"] --> API
    API --> Board["Webhook Embed 更新 (200+ サーバー)"]
    API --> Match["通知条件マッチング"]
    Match --> Queue["レート制御 DM キュー"]
    Queue -->|成功リセット / 3回連続失敗で削除| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Webhook 自動再利用**: コールドスタート時にチャンネル既存の Bot Webhook を回収し、重複作成を防ぎます。
- **堅牢な DM 配信**: Discord `50007` / `50278` DM 拒否を適切に処理し、連続 3 回失敗時に DB レコードを自動削除します。
- **統合リージョン対応**: **ASIA / HMT / SEA**（`asia` 統合）、**America**、**Europe** に対応。

---

## 🎮 コマンド一覧

| コマンド | 対象 | 説明 |
| :--- | :--- | :--- |
| `/dna commissions` | 全員 | 現在の依頼密書を自分だけのエフェメラルメッセージで確認 |
| `/dna notify_add` | 全員 | `region` / `category` / `mission` を指定して DM 通知を登録 |
| `/dna notify_list` | 全員 | 登録中の通知と ID を一覧表示（25 件超で自動分割） |
| `/dna notify_remove` | 全員 | ID を指定して通知登録を解除 |
| `/dna language` | 全員 | Bot の応答言語を変更 |
| `/dna help` | 全員 | ヘルプセンターとコマンド一覧を表示 |
| `/dna set_channel` | サーバー管理者 | 指定チャンネルに自動更新される密書ボードを設置 |
| `/dna refresh` | Bot オーナー | ボードと DM 通知を手動で即時更新 |
| `/dna tp` | Bot オーナー | DM 通知処理を手動実行 |
| `/dna token_status` | Bot オーナー | 各リージョンのトークン経過日数・`refreshToken`・`devCode` を確認 |

---

## 🚀 クイックスタート

```bash
# 1. 依存パッケージをインストール (Node.js 24+ 推奨)
pnpm install

# 2. 環境変数を設定
cp .env.example .env

# 3. Lunoloft アカウントにログイン (data/region-tokens.json にローカル保存)
pnpm run token:login

# 4. テスト実行 & Bot 起動
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Supabase スキーマ (クリックして展開)</strong></summary>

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
  <strong>フィードバック &amp; コミュニティサポート</strong><br/>
  バグ報告や機能要望はこちらの Discord サーバーへ：<a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>Built with ❤️ for the <strong>Duet Night Abyss</strong> community</sub>
</div>
