<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-Feedback%20y%20Soporte-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**Tableros horarios de Comisiones Secretas y alertas personalizadas por MD para *Duet Night Abyss*, diseñado para múltiples servidores con baja latencia.**

[English](../README.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md) · [日本語](./README.ja.md) · [한국어](./README.ko.md) · **Español** · [Français](./README.fr.md) · [Русский](./README.ru.md)

[Comisiones rastreadas](#-comisiones-rastreadas) · [Características](#-características) · [Arquitectura](#-arquitectura) · [Comandos](#-comandos) · [Inicio rápido](#-inicio-rápido)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> Comisiones rastreadas

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="Personaje" /><br/>
      <strong>Personaje</strong><br/>
      <sub>Cartas Secretas y misiones activas</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="Arma" /><br/>
      <strong>Arma</strong><br/>
      <sub>Cartas Secretas y misiones activas</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="Insignia Demoníaca" /><br/>
      <strong>Insignia Demoníaca</strong><br/>
      <sub>Cartas Secretas y misiones activas</sub>
    </td>
  </tr>
</table>

---

## ✨ Características

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ Sincronización horaria sin desfase</strong><br/>
      Consulta 35-40s después de cada hora con una re-verificación automática a los 15s para evitar rotaciones antiguas.
    </td>
    <td width="50%">
      <strong>🔔 Alertas por MD y limpieza automática</strong><br/>
      Filtra por región, categoría y misión; elimina automáticamente suscripciones tras 3 fallos consecutivos de envío.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Renovación automática de Lunoloft</strong><br/>
      Soporta intercambio con <code>refreshToken</code>, renovación proactiva cada 10 días y alertas por MD al propietario.
    </td>
    <td width="50%">
      <strong>🌐 Localización en 8 idiomas</strong><br/>
      Comandos slash y embeds traducidos en Español, EN, 简体中文, 繁體中文, 日本語, 한국어, FR y RU.
    </td>
  </tr>
</table>

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    S["Programador horario (+35-40s + 15s re-check)"] --> API["Cliente API Lunoloft"]
    Auth["Auto-renovación (refreshToken)"] --> API
    API --> Board["Actualizador Webhook (200+ Servidores)"]
    API --> Match["Motor de coincidencias"]
    Match --> Queue["Cola de MD con límite de tasa"]
    Queue -->|Éxito / Limpiar >= 3 fallos| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Reclamación de Webhooks**: Recupera webhooks existentes por canal al iniciar para evitar duplicados.
- **Cola de entrega resiliente**: Gestiona bloqueos de MD (`50007` / `50278`), reinicia `fail_count` al enviar y depura suscripciones tras 3 fallos seguidos.
- **Cobertura regional unificada**: Rastrea **ASIA / HMT / SEA** (`asia`), **America** y **Europe**.

---

## 🎮 Comandos

| Comando | Acceso | Descripción |
| :--- | :--- | :--- |
| `/dna commissions` | Todos | Ver las comisiones actuales en una respuesta privada |
| `/dna notify_add` | Todos | Suscribirse a alertas MD por `region`, `category` y `mission` |
| `/dna notify_list` | Todos | Listar tus suscripciones activas con ID |
| `/dna notify_remove` | Todos | Eliminar una suscripción mediante su ID |
| `/dna language` | Todos | Cambiar el idioma personal del bot |
| `/dna help` | Todos | Abrir el centro de ayuda y resumen de comandos |
| `/dna set_channel` | Admin | Fijar y actualizar automáticamente el tablero en un canal |
| `/dna refresh` | Propietario | Forzar actualización inmediata de tableros y alertas |
| `/dna tp` | Propietario | Ejecutar manualmente el envío de notificaciones MD |
| `/dna token_status` | Propietario | Revisar antigüedad del token, `refreshToken` y `devCode` |

---

## 🚀 Inicio rápido

```bash
# 1. Instalar dependencias (Node.js 24+ recomendado)
pnpm install

# 2. Configurar variables de entorno
cp .env.example .env

# 3. Iniciar sesión en regiones de Lunoloft (guardado local en data/region-tokens.json)
pnpm run token:login

# 4. Ejecutar pruebas e iniciar el bot
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Esquema Supabase (Clic para expandir)</strong></summary>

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
  <strong>Feedback y Soporte Comunitario</strong><br/>
  ¿Encontraste un error o tienes sugerencias? Únete a nuestro Discord: <a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>Hecho con ❤️ para la comunidad de <strong>Duet Night Abyss</strong></sub>
</div>
