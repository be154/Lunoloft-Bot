# Lunoloft Bot

This bot posts Duet Night Abyss covert commissions on an hourly schedule.
It stores guild config + notification subscriptions in Supabase.

## Setup

1) Use Node 24 (recommended) then install deps:

```
pnpm install
```

2) Copy `.env.example` to `.env` and fill in:

- `DISCORD_TOKEN`
- `DISCORD_CLIENT_ID`
- optional: `DISCORD_GUILD_ID` for faster guild-only command registration
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

3) Edit `data/region-tokens.json` with tokens for each region.

## Supabase setup (step-by-step)

1) Create a project at https://supabase.com and open the SQL editor.
2) Run the following SQL to create tables:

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
  delivery text not null default 'dm'
);

create index if not exists idx_subs_guild on notification_subscriptions(guild_id);
create index if not exists idx_subs_user on notification_subscriptions(user_id);

create table if not exists user_prefs (
  user_id text primary key,
  language text not null
);
```

3) Go to Project Settings → API:
   - Copy the `URL` into `SUPABASE_URL`
   - Copy the `service_role` key into `SUPABASE_SERVICE_ROLE_KEY`

Note: keep the service role key private. Do not expose it to clients.

## Migration from bot.sqlite

If you have existing data in `data/bot.sqlite`, run:

```
pnpm run migrate:sqlite
```

After verifying the data in Supabase, delete the old artifacts:

```
Remove-Item -Force data/bot.sqlite
Remove-Item -Force tools/migrate_sqlite_to_supabase.js
```

Then remove `sql.js` from dependencies and run `pnpm install` again.

4) Run the bot:

```
pnpm start
```

## Commands

- `/dna set_channel` sets the embed channel for this server.
- `/dna refresh` forces a refresh.
- `/dna notify_add` subscribes to notifications.
- `/dna notify_list` lists your subscriptions.
- `/dna notify_remove` removes a subscription by id.

The bot refreshes 10-20 seconds after each hour, and also refreshes if
`data/region-tokens.json` changes.

## User Guide (English)

### Server Admin

1) Invite the bot to your server (with send/embed permissions).
2) Run `/dna set_channel` in the channel you want the commission panel.
3) (Optional) set the `region` option to limit the embed to one region.
4) Use `/dna refresh` (owner-only) to force a refresh.

### DM Users

1) DM the bot and run `/dna language` to set your preferred language.
2) Run `/dna notify_add` to subscribe to commission alerts (DM-only).
3) Run `/dna notify_list` to see your subscriptions.
4) Run `/dna notify_remove` to remove a subscription.

## 用户指南（简体中文）

### 服务器管理员

1) 邀请机器人进入服务器（需要发送消息与嵌入链接权限）。
2) 在目标频道运行 `/dna set_channel`，发布委托面板。
3) 使用 `/dna refresh`（仅限所有者）手动刷新。

### 私信用户

1) 私信机器人并运行 `/dna language` 设置语言。
2) 运行 `/dna notify_add` 订阅委托提醒（仅私信）。
3) 运行 `/dna notify_list` 查看订阅。
4) 运行 `/dna notify_remove` 移除订阅。

## 使用者指南（繁體中文）

### 伺服器管理員

1) 邀請機器人進入伺服器（需要發送訊息與嵌入連結權限）。
2) 在目標頻道執行 `/dna set_channel`，發布委託面板。
3) 使用 `/dna refresh`（僅限擁有者）手動刷新。

### 私訊使用者

1) 私訊機器人並執行 `/dna language` 設定語言。
2) 執行 `/dna notify_add` 訂閱委託提醒（僅私訊）。
3) 執行 `/dna notify_list` 查看訂閱。
4) 執行 `/dna notify_remove` 移除訂閱。
