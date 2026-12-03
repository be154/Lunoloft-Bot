# Lunoloft Bot

A lightweight Discord bot that posts **Duet Night Abyss** hourly covert commissions across **ASIA / HMT / SEA**, **America**, and **Europe**, with personalized DM alerts and multi-language support.

## Features

- **Hourly Commission Board**: Updates server embed panels via webhooks 35-40s past each hour (with automatic stale-cache re-check).
- **DM Alerts**: Subscribe to specific regions, categories (`Character`, `Weapon`, `Demon Wedge`), and mission types.
- **Auto-Refreshing Tokens**: Renews Lunoloft API tokens automatically via `refreshToken` on schedule and on auth errors.
- **8 Languages**: English, 简体中文, 繁體中文, 日本語, 한국어, Español, Français, Русский.

## Quick Start

1. **Install dependencies** (Node.js 24+ recommended):

```bash
pnpm install
```

2. **Configure environment**:

Copy `.env.example` to `.env` and fill in your `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_OWNER_ID`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.

3. **Set up Supabase tables**:

Run this in your Supabase SQL Editor:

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

4. **Sign in to Lunoloft regions** (stores `token` + `refreshToken` in `data/region-tokens.json`):

```bash
pnpm run token:login
```

5. **Run the bot**:

```bash
pnpm start
```

## Commands

| Command | Scope | Description |
| --- | --- | --- |
| `/dna commissions` | Everyone | View current covert commissions privately |
| `/dna notify_add` | Everyone | Subscribe to DM alerts (`region`, `category`, `mission`) |
| `/dna notify_list` | Everyone | View your active DM subscriptions |
| `/dna notify_remove` | Everyone | Remove a subscription by ID |
| `/dna language` | Everyone | Set bot response language |
| `/dna help` | Everyone | Show help center |
| `/dna set_channel` | Server Admin | Pin live commission embed to a channel |
| `/dna refresh` | Owner | Force immediate refresh of embeds & alerts |
| `/dna tp` | Owner | Manually trigger DM notifications |
| `/dna token_status` | Owner | Check region token age and auto-refresh status |
