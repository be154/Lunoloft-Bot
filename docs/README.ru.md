<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-Обратная%20связь-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**Ежечасное расписание «Тайных поручений» и персональные ЛС-уведомления для *Duet Night Abyss* для множества серверов.**

[English](../README.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md) · [日本語](./README.ja.md) · [한국어](./README.ko.md) · [Español](./README.es.md) · [Français](./README.fr.md) · **Русский**

[Отслеживаемые поручения](#-отслеживаемые-поручения) · [Возможности](#-возможности) · [Архитектура](#-архитектура) · [Команды](#-команды) · [Быстрый старт](#-быстрый-старт)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> Отслеживаемые поручения

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="Персонаж" /><br/>
      <strong>Персонаж</strong><br/>
      <sub>Тайные письма и типы миссий</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="Оружие" /><br/>
      <strong>Оружие</strong><br/>
      <sub>Тайные письма и типы миссий</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="Клин" /><br/>
      <strong>Клин</strong><br/>
      <sub>Тайные письма и типы миссий</sub>
    </td>
  </tr>
</table>

---

## ✨ Возможности

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ Точная ежечасная синхронизация</strong><br/>
      Запрос через 35-40 сек. после начала часа с повторной проверкой через 15 сек., чтобы не отправлять старую ротацию.
    </td>
    <td width="50%">
      <strong>🔔 ЛС-оповещения и автоочистка</strong><br/>
      Фильтры по региону, категории и миссии; подписки с 3 неудачными доставками подряд удаляются из БД.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Автопродление токенов Lunoloft</strong><br/>
      Обмен <code>refreshToken</code>, упреждающее обновление каждые 10 дней и резервные уведомления владельцу.
    </td>
    <td width="50%">
      <strong>🌐 Локализация на 8 языков</strong><br/>
      Полный перевод команд и embed-сообщений: Русский, EN, 简体中文, 繁體中文, 日本語, 한국어, ES и FR.
    </td>
  </tr>
</table>

---

## 🏗️ Архитектура

```mermaid
flowchart LR
    S["Планировщик (+35-40с + 15с проверка)"] --> API["Клиент Lunoloft API"]
    Auth["Автообновление (refreshToken)"] --> API
    API --> Board["Webhook-обновление (200+ серверов)"]
    API --> Match["Поиск совпадений"]
    Match --> Queue["Очередь ЛС с rate-limit"]
    Queue -->|Успех / Удаление >= 3 ошибок| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Восстановление Webhook**: Повторно использует существующие вебхуки бота в каналах при запуске без создания дублей.
- **Устойчивая очередь ЛС**: Корректно обрабатывает блокировки ЛС (`50007` / `50278`) и очищает недоступные подписки после 3 неудач подряд.
- **Единые регионы**: Поддерживает **ASIA / HMT / SEA** (`asia`), **America** и **Europe**.

---

## 🎮 Команды

| Команда | Доступ | Описание |
| :--- | :--- | :--- |
| `/dna commissions` | Все | Показать текущие поручения в приватном ответе |
| `/dna notify_add` | Все | Подписаться на ЛС-оповещения (`region`, `category`, `mission`) |
| `/dna notify_list` | Все | Список активных подписок с ID |
| `/dna notify_remove` | Все | Удалить подписку по её ID |
| `/dna language` | Все | Сменить личный язык ответов бота |
| `/dna help` | Все | Открыть справку и список команд |
| `/dna set_channel` | Админ | Закрепить и автообновлять доску поручений в канале |
| `/dna refresh` | Владелец | Принудительно обновить доски и уведомления |
| `/dna tp` | Владелец | Запустить рассылку ЛС вручную |
| `/dna token_status` | Владелец | Проверить возраст токенов, `refreshToken` и `devCode` |

---

## 🚀 Быстрый старт

```bash
# 1. Установите зависимости (рекомендуется Node.js 24+)
pnpm install

# 2. Настройте переменные окружения
cp .env.example .env

# 3. Войдите в аккаунты Lunoloft (сохраняется локально в data/region-tokens.json)
pnpm run token:login

# 4. Запустите тесты и бота
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Схема Supabase (Нажмите, чтобы раскрыть)</strong></summary>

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
  <strong>Обратная связь и поддержка</strong><br/>
  Нашли ошибку или есть предложение? Присоединяйтесь к Discord: <a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>Сделано с ❤️ для сообщества <strong>Duet Night Abyss</strong></sub>
</div>
