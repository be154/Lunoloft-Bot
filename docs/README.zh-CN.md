<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-问题反馈与支持-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**面向《二重螺旋》(Duet Night Abyss) 的整点委托密函实时播报与私信订阅机器人，为低延迟多服务器并发场景设计。**

[English](../README.md) · **简体中文** · [繁體中文](./README.zh-TW.md) · [日本語](./README.ja.md) · [한국어](./README.ko.md) · [Español](./README.es.md) · [Français](./README.fr.md) · [Русский](./README.ru.md)

[密函分类](#-密函分类) · [核心特性](#-核心特性) · [系统架构](#-系统架构) · [指令列表](#-指令列表) · [快速部署](#-快速部署)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> 密函分类

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="角色密函" /><br/>
      <strong>角色</strong><br/>
      <sub>整点委托关卡实时追踪</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="武器密函" /><br/>
      <strong>武器</strong><br/>
      <sub>整点委托关卡实时追踪</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="魔之楔密函" /><br/>
      <strong>魔之楔</strong><br/>
      <sub>整点委托关卡实时追踪</sub>
    </td>
  </tr>
</table>

---

## ✨ 核心特性

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ 零漂移整点同步</strong><br/>
      每小时整点后 35-40 秒触发拉取，并内置 15 秒旧缓存自动复查，避免播报上一小时的旧任务。
    </td>
    <td width="50%">
      <strong>🔔 限流私信推送与自动清理</strong><br/>
      支持按区服、密函类型与关卡精确匹配订阅；私信连续失败 3 次自动从数据库移除以节省资源。
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Lunoloft Token 自动续期</strong><br/>
      内置 <code>refreshToken</code> 刷新机制、每 10 天主动续期、鉴权失败自动重试及管理员告警。
    </td>
    <td width="50%">
      <strong>🌐 8 语种完整本地化</strong><br/>
      斜杠命令与嵌入面板完整支持 简体中文、繁體中文、EN、日本語、한국어、ES、FR、RU。
    </td>
  </tr>
</table>

---

## 🏗️ 系统架构

```mermaid
flowchart LR
    S["整点调度器 (+35-40s + 15s 复查)"] --> API["Lunoloft API 客户端"]
    Auth["Token 自动续期 (refreshToken)"] --> API
    API --> Board["Webhook 面板更新 (200+ 服务器)"]
    API --> Match["订阅规则匹配引擎"]
    Match --> Queue["限流私信发送队列"]
    Queue -->|成功重置 / 连续失败 3 次清理| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Webhook 自动复用**：冷启动时自动认领频道已有机器人 Webhook，避免重复创建。
- **高可用发送队列**：妥善处理 Discord `50007` / `50278` 私信屏蔽错误并在连续 3 次投递失败后自动清理无效订阅。
- **区服合并适配**：完整支持 **ASIA / HMT / SEA**（合并为 `asia`）、**America** 与 **Europe**。

---

## 🎮 指令列表

| 指令 | 权限 | 说明 |
| :--- | :--- | :--- |
| `/dna commissions` | 所有人 | 仅自己可见，查询当前最新委托密函 |
| `/dna notify_add` | 所有人 | 按区服、密函分类、关卡订阅私信提醒 |
| `/dna notify_list` | 所有人 | 查看全部已激活订阅与 ID（超过 25 项自动分页） |
| `/dna notify_remove` | 所有人 | 根据订阅 ID 移除提醒 |
| `/dna language` | 所有人 | 设置个人响应语言 |
| `/dna help` | 所有人 | 打开帮助中心与指令概览 |
| `/dna set_channel` | 服务器管理员 | 绑定并自动刷新实时委托密函看板 |
| `/dna refresh` | 机器人所有者 | 立即强制刷新所有看板与订阅推送 |
| `/dna tp` | 机器人所有者 | 手动触发一次私信推送检测 |
| `/dna token_status` | 机器人所有者 | 查看各区服 Token 年龄、`refreshToken` 与 `devCode` 状态 |

---

## 🚀 快速部署

```bash
# 1. 安装依赖（推荐 Node.js 24+）
pnpm install

# 2. 配置环境变量
cp .env.example .env

# 3. 登录 Lunoloft 账号（将 token 与 refreshToken 存至本地 data/region-tokens.json）
pnpm run token:login

# 4. 运行单元测试并启动机器人
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Supabase 建表 SQL（点击展开）</strong></summary>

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
  <strong>问题反馈与社区支持</strong><br/>
  遇到 Bug 或有功能建议，欢迎加入 Discord 反馈群：<a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>为 <strong>Duet Night Abyss</strong> 玩家社区打造 ❤️</sub>
</div>
