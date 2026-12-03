<div align="center">

<img src="../assets/banner.svg" alt="Lunoloft Bot Banner" width="840" />

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](../LICENSE)
[![Feedback Discord](https://img.shields.io/badge/Discord-Feedback%20%26%20Support-6366F1?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/WpzkRKFqA6)

**Tableaux horaires de Covert Commissions et alertes DM personnalisées pour *Duet Night Abyss*, conçu pour une faible latence multi-serveurs.**

[English](../README.md) · [简体中文](./README.zh-CN.md) · [繁體中文](./README.zh-TW.md) · [日本語](./README.ja.md) · [한국어](./README.ko.md) · [Español](./README.es.md) · **Français** · [Русский](./README.ru.md)

[Commissions suivies](#-commissions-suivies) · [Fonctionnalités](#-fonctionnalités) · [Architecture](#-architecture) · [Commandes](#-commandes) · [Démarrage rapide](#-démarrage-rapide)

</div>

---

## <img src="../assets/icons/covert-walnut.png" width="24" align="absmiddle" alt="Covert Icon" /> Commissions suivies

<table>
  <tr>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-character.webp" width="76" alt="Personnage" /><br/>
      <strong>Personnage</strong><br/>
      <sub>Lettres Secrètes et missions actives</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-weapon.webp" width="76" alt="Arme" /><br/>
      <strong>Arme</strong><br/>
      <sub>Lettres Secrètes et missions actives</sub>
    </td>
    <td align="center" width="33%">
      <img src="../assets/icons/covert-wedge.webp" width="76" alt="Cale démoniaque" /><br/>
      <strong>Cale démoniaque</strong><br/>
      <sub>Lettres Secrètes et missions actives</sub>
    </td>
  </tr>
</table>

---

## ✨ Fonctionnalités

<table>
  <tr>
    <td width="50%">
      <strong>⏱️ Synchronisation horaire précise</strong><br/>
      Interroge l'API 35-40s après chaque heure avec une re-vérification à 15s pour éviter d'envoyer l'ancienne rotation.
    </td>
    <td width="50%">
      <strong>🔔 Alertes DM et nettoyage automatique</strong><br/>
      Filtre par région, catégorie et mission, puis supprime les abonnements après 3 échecs d'envoi consécutifs.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>🔑 Renouvellement automatique Lunoloft</strong><br/>
      Prend en charge <code>refreshToken</code>, le renouvellement proactif sous 10 jours et les alertes propriétaire.
    </td>
    <td width="50%">
      <strong>🌐 Localisation en 8 langues</strong><br/>
      Commandes slash et embeds traduits en Français, EN, 简体中文, 繁體中文, 日本語, 한국어, ES et RU.
    </td>
  </tr>
</table>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    S["Planificateur horaire (+35-40s + 15s check)"] --> API["Client API Lunoloft"]
    Auth["Auto-refresh (refreshToken)"] --> API
    API --> Board["Webhooks Embeds (200+ Serveurs)"]
    API --> Match["Moteur d'abonnements"]
    Match --> Queue["File DM avec rate-limit"]
    Queue -->|Succès / Suppression >= 3 échecs| DB[("Supabase PostgreSQL")]
    Board --> DB
```

- **Récupération des Webhooks** : Réutilise les webhooks existants du bot au démarrage pour éviter les doublons.
- **File d'attente résiliente** : Gère proprement les blocages DM Discord (`50007` / `50278`) et nettoie les abonnements injoignables après 3 échecs consécutifs.
- **Couverture régionale unifiée** : Suit **ASIA / HMT / SEA** (`asia`), **America** et **Europe**.

---

## 🎮 Commandes

| Commande | Accès | Description |
| :--- | :--- | :--- |
| `/dna commissions` | Tous | Afficher les commissions en cours en réponse privée |
| `/dna notify_add` | Tous | S'abonner aux alertes DM (`region`, `category`, `mission`) |
| `/dna notify_list` | Tous | Lister vos abonnements actifs avec leurs IDs |
| `/dna notify_remove` | Tous | Supprimer un abonnement via son ID |
| `/dna language` | Tous | Définir votre langue de réponse |
| `/dna help` | Tous | Ouvrir le centre d'aide |
| `/dna set_channel` | Admin | Épingler et actualiser le tableau en direct dans un salon |
| `/dna refresh` | Propriétaire | Forcer l'actualisation des tableaux et des alertes |
| `/dna tp` | Propriétaire | Lancer manuellement la passe d'alertes DM |
| `/dna token_status` | Propriétaire | Vérifier l'âge des tokens, `refreshToken` et `devCode` |

---

## 🚀 Démarrage rapide

```bash
# 1. Installer les dépendances (Node.js 24+ recommandé)
pnpm install

# 2. Configurer l'environnement
cp .env.example .env

# 3. Se connecter aux régions Lunoloft (sauvegardé localement dans data/region-tokens.json)
pnpm run token:login

# 4. Lancer les tests et démarrer le bot
pnpm test
pnpm start
```

<details>
<summary><strong>🗄️ Schéma Supabase (Cliquer pour afficher)</strong></summary>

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
  <strong>Feedback &amp; Support Communautaire</strong><br/>
  Un bug ou une suggestion ? Rejoignez notre Discord : <a href="https://discord.gg/WpzkRKFqA6">https://discord.gg/WpzkRKFqA6</a><br/><br/>
  <sub>Créé avec ❤️ pour la communauté <strong>Duet Night Abyss</strong></sub>
</div>
