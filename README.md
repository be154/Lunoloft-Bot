<div align="center">

<img src="./assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tests](https://img.shields.io/badge/Tests-node%3Atest-0EA5E9?style=for-the-badge&logo=checkmarx&logoColor=white)](#-quick-start)

**Hourly covert commission boards and personalized DM alerts for *Duet Night Abyss*, built for low-latency multi-guild scale.**

[Features](#-features) · [Architecture](#-architecture) · [Commands](#-commands) · [Quick Start](#-quick-start)

</div>

---

## ✨ Features

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ Drift-Free Hourly Sync</strong><br/>
      Polls 35-40s past each hour with a single 15s stale-cache re-check so servers never receive last hour's rotation.
    </td>
    <td width="50%">
      <strong>🔔 Rate-Limited DM Alerts</strong><br/>
      Matches user subscriptions by region, category, and mission type, and auto-prunes subscriptions after 3 consecutive delivery failures.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Self-Refreshing Lunoloft Auth</strong><br/>
      Supports <code>refreshToken</code> exchange, proactive 10-day renewal, reactive auth retry, and owner DM fallback alerts.
    </td>
    <td width="50%">
      <strong>🌐 8-Language Localization</strong><br/>
      Full slash-command and embed translations for EN, 简体中文, 繁體中文, 日本語, 한국어, ES, FR, and RU.
    </td>
  </tr>
</table>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    S["Hourly Scheduler (+35-40s + 15s re-check)"] --> API["Lunoloft API Client"]
    Auth["Token Auto-Refresh (refreshToken)"] --> API
    API --> Board["Webhook Embed Updater (200+ Guilds)"]
    API --> Match["Subscription Matcher"]
    Match --> Queue["Rate-Limited DM Queue"]
    Queue -->|Sent / Prune >= 3 Fails| DB[("Supabase PostgreSQL")]
    Board --> DB
```

**Design highlights:**
- **Webhook Reclamation**: On cold start with an empty local webhook cache, reclaims existing bot webhooks per channel to avoid duplicates.
- **Resilient Delivery Queue**: Handles Discord DM permission blocks (`50007` / `50278`) and network errors cleanly, resetting `fail_count` on success and pruning dead subscriptions after 3 consecutive failures.
- **Unified Regional Coverage**: Tracks **ASIA / HMT / SEA** (unified into `asia`), **America**, and **Europe**.

---

## 🎮 Commands

| Command | Access | Description |
| :--- | :--- | :--- |
| `/dna commissions` | Everyone | View live covert commissions in a private ephemeral reply |
| `/dna notify_add` | Everyone | Subscribe to DM alerts by `region`, `category`, and `mission` |
| `/dna notify_list` | Everyone | List all active subscriptions with IDs (auto-chunked over 25 fields) |
| `/dna notify_remove` | Everyone | Remove one of your subscriptions by ID |
| `/dna language` | Everyone | Change your personal response language |
| `/dna help` | Everyone | Open interactive guide and command overview |
| `/dna set_channel` | Server Admin | Pin and auto-update a live commission board in a channel |
| `/dna refresh` | Owner | Trigger immediate embed refresh and alert dispatch |
| `/dna tp` | Owner | Manually run the DM notification pass |
| `/dna token_status` | Owner | Inspect per-region token age, `refreshToken`, and `devCode` health |

---

## 🚀 Quick Start

```bash
# 1. Install dependencies (Node.js 24+ recommended)
pnpm install

# 2. Configure environment variables
cp .env.example .env

# 3. Sign in to Lunoloft regions (saves token + refreshToken locally in data/region-tokens.json)
pnpm run token:login

# 4. Run unit tests & start the bot
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Supabase Schema (Click to expand)</strong></summary>

Run the following SQL in your Supabase SQL Editor:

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
  <sub>Built with ❤️ for the <strong>Duet Night Abyss</strong> community</sub>
</div>
