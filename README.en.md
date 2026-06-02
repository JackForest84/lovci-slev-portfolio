<div align="center">

<img src="assets/logo-light.png" alt="Lovci-Slev.cz" height="64" />

# Lovci-Slev.cz — community deal-hunting platform

**A real community deal-hunting platform — conceived, built, and operated solo, with AI as the engineering team.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-FTS-4169E1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/tests-Vitest_%2B_Playwright-6E9F18?logo=vitest&logoColor=white)

🌐 **Live:** **[www.lovci-slev.cz](https://www.lovci-slev.cz)**

**🇬🇧 English** · [🇨🇿 Čeština](README.md)

</div>

> [!IMPORTANT]
> **This is a curated, read-only code showcase — not a runnable app, and not open source.**
> It contains *selected* modules from a private, commercial project, published for portfolio
> review. Please don't copy or reuse the code — see **[LICENSE](LICENSE)**.

---

## What it is

**Lovci-Slev.cz** ("Deal Hunters") is a live community platform for sharing and discovering genuine
discounts. Members post deals, the community up/down-votes them into a **"temperature"** ranking,
and a gamification layer rewards quality contributors. The point: the community doesn't just
*find* deals — it *rates* them, which surfaces whether something is a **real discount or just a
retailer's marketing**. Users can also set up **deal alarms** ("Stopař") that watch for matching
offers and notify them in-app, by e-mail, or via Telegram.

It's a full product — auth, moderation, search, notifications, an admin center, automated
price-checking, SEO — built and operated as a real service (Cloudflare + PM2 cluster + PostgreSQL).

## 🧭 How I build — my role

I conceive the product and own the whole system around it. **What I bring isn't hand-written code —
it's the idea, the architecture, the infrastructure, the safety nets, and the accountability.** AI is
my engineering team; my job is to point it in the right direction and make sure the result is correct,
safe, and recoverable.

> **Whether a human or an AI writes the code, both make mistakes.**
> What matters is the *system around it*: that a mistake gets caught, and that I can roll back.
> The setup matters more than hand-coding skill.

- **Vision & product.** I bring the idea and the *why* — here, a community that doesn't just *find* deals but *rates* them, so you can tell a real discount from a retailer's marketing.
- **Design, then delegate.** I work out the technical approach and approve it; AI (with SSH access) implements against that plan.
- **I own the safety net.** Infrastructure, backups, rollbacks, monitoring, documentation, and a test environment for critical changes — so failures are caught and reversible.
- **Verify with every means available.** I'm the tester and the last line of defense: I review, run, audit, and decide what ships.
- **Re-audit on every new model.** Each stronger AI model is a trigger to audit the whole project, fix what it finds, and raise the bar.
- **In the loop, in charge.** AI runs most of the operational work, but I stay informed and make the calls — because the responsibility is mine alone.

**This project is also my proof of concept.** I'm not just *claiming* this way of building works — I
run a real, public product on it, with my name attached. I'm staking my reputation on the bet: if I'm
wrong, it breaks — in public. So far, it holds. 🙂

**What I'm good at:** finding a workable solution, taking responsibility, seeing it through to the end,
and staying resourceful when things break. **Infrastructure, automation, AI orchestration, and
operations** are where I'm most at home.

## 📸 Screenshots

| Homepage | Deal detail |
|:---:|:---:|
| ![Homepage](assets/screen-home.png) | ![Deal detail](assets/screen-deal.png) |
| **Loot — gamification** | **Admin center** |
| ![Loot](assets/screen-gamification.png) | ![Admin center](assets/screen-admin.png) |

## ✨ Features

- 🏷️ **Deals** with price / original price / auto-computed discount, image gallery, coupon codes, store & category
- 🌡️ **Community voting** → "temperature" hotness ranking; threaded comments with their own voting
- 🎮 **Gamification** — XP, titles/levels, badges, leaderboard (with anti-farming safeguards)
- 🐾 **Stopař (deal alarms)** — keyword + price/store/category filters, real-time match worker, multi-channel notifications
- 🛡️ **Automated content moderation** — profanity/severity engine resilient to obfuscation (leetspeak, homoglyphs, diacritics)
- 🔎 **Full-text search** powered by PostgreSQL `tsvector` / `tsquery`
- 🔔 **Notifications** — in-app, e-mail (Resend), Telegram bot
- 🧑‍💼 **Admin center** — moderation queue, analytics, ingest/robot candidate review, price-check approvals
- 🤖 **Price-refresh bot** — periodically re-checks live prices and flags mismatches/expired deals
- 🚀 **SEO** — JSON-LD structured data, dynamic OG images, sitemap, RSS-style ingest

## 🛠️ Tech stack

| Area | Stack |
|---|---|
| Framework | **Next.js 16** (App Router, RSC), **React 19**, **TypeScript** (`strict`) |
| Data | **Prisma 7** + **PostgreSQL** (driver adapter, full-text search, ~30 models) |
| UI | **Tailwind CSS**, Radix primitives, TipTap rich editor, hand-rolled SVG charts |
| Auth | **JWT** (`jose`, HS256) + DB-backed sessions, **bcrypt**, 2FA for admins |
| Validation | **Zod** on every input boundary |
| Infra / ops | Cloudflare, **PM2** cluster, cron workers, **Sentry**, **Resend** |
| Quality | **Vitest** (unit) + **Playwright** (e2e), ESLint |

## 🏗️ Architecture (high level)

```mermaid
flowchart LR
  U([Users]) --> CF[Cloudflare]
  CF --> APP["Next.js App Router<br/>(PM2 cluster)"]
  APP --> DB[("PostgreSQL<br/>full-text search")]
  APP --> RS[Resend e-mail]
  APP --> TG[Telegram bot]
  APP --> SE[Sentry]
  CRON["Cron workers<br/>(match · notify · price-refresh)"] --> APP
```

## 🔍 Inside the product

> A sample of the engineering inside the product. The code is AI-implemented; I design, audit, and own it.
> Comments are in Czech (the product's language).

### 🔒 Security & robustness
- **[`lib/url-safety.ts`](lib/url-safety.ts)** — SSRF defense: resolves DNS and validates **every** returned address (private/loopback/link-local/CGNAT, IPv4-mapped IPv6), re-validates after redirects.
- **[`lib/image-fetch.ts`](lib/image-fetch.ts)** — hardened remote-image pipeline: timeout + streamed byte-limit, magic-byte check, `sharp` re-encode (strips EXIF), structured error codes.
- **[`lib/json-ld.ts`](lib/json-ld.ts)** + **[`lib/sanitize-html.ts`](lib/sanitize-html.ts)** — XSS defense: JSON-LD `</script>` escaping and an allow-list HTML sanitizer for rich content.
- **[`lib/auth.ts`](lib/auth.ts)** · **[`lib/authz.ts`](lib/authz.ts)** · **[`lib/internal-auth.ts`](lib/internal-auth.ts)** — JWT + sliding DB sessions, ban enforcement on every request, role guards, constant-time token comparison.

### 🗄️ Data modeling & integrity
- **[`prisma/schema.prisma`](prisma/schema.prisma)** — a thoroughly documented ~30-model schema: deliberate cascade vs. set-null, purposeful composite indexes, documented denormalization, FTS via a `tsvector` trigger.
- **[`lib/deal-delete.ts`](lib/deal-delete.ts)** + **[`app/api/deals/[id]/report-expired/route.ts`](app/api/deals/%5Bid%5D/report-expired/route.ts)** — atomic transactions that keep denormalized counters consistent; race-safe (`count()` recompute, P2002 handling).
- **[`lib/validators/deal.ts`](lib/validators/deal.ts)** — Zod schemas, incl. a defensive `optionalDate` that prevents a real `new Date(0)` → 1970 coercion bug.

### 🧠 Algorithms
- **[`lib/moderation/normalize.ts`](lib/moderation/normalize.ts)** + **[`match.ts`](lib/moderation/match.ts)** — text normalization (homoglyph map, leetspeak, diacritics, repeat-collapse) + a severity matcher that resists obfuscation.
- **[`lib/stopar/build-tsquery.ts`](lib/stopar/build-tsquery.ts)** — builds injection-safe PostgreSQL `to_tsquery` text from raw user keywords (ALL / ANY / EXACT phrase modes).
- **[`lib/gamification/engine.ts`](lib/gamification/engine.ts)** + **[`constants.ts`](lib/gamification/constants.ts)** — XP / titles / badges with idempotent awards (anti-farming) and fail-safe wrappers that never break the primary action.

### 🎨 Frontend & accessibility
- **[`lib/use-focus-trap.ts`](lib/use-focus-trap.ts)** — dependency-free focus-trap hook (ESC, focus restore, ref-stable callbacks) used across all modals.

### ✅ Tests
- **[`tests/unit/`](tests/unit/)** — Vitest unit tests covering the trickiest pure logic: moderation normalization, gamification thresholds, FTS query building, price math, and the epoch-0 date regression.

## ✅ Standards I set & verify

> The code is AI-implemented; these are the bars I require and check for.

- **Strict TypeScript** end-to-end; `any` is essentially absent.
- **Zod validation** at every input boundary; explicit error handling over silent failure.
- **Defense-in-depth security** — layered auth, SSRF & XSS hardening, constant-time secrets, fail-closed webhooks.
- **Atomic data invariants** — denormalized counters maintained inside `$transaction`.
- **Tested & audited** — unit + e2e tests, and the codebase passed a focused security/quality audit (XSS, data-integrity, and money-precision fixes).
- **Documented intent** — comments explain *why*, often referencing the production incident that motivated the decision.

## 👤 About the author

> **Jakub Forejt** — solo builder & product owner
> I design the product, build and run the infrastructure, and direct development with **AI as my implementation engine** — I test, decide, and own the result end-to-end. I'd wanted to build Lovci-Slev.cz for years; in 2026, with AI as the accelerator, I finally shipped it solo.
>
> 📫 **[jakub@forejt.it](mailto:jakub@forejt.it)**

*Lovci-Slev.cz is a real, running product — see it live at [www.lovci-slev.cz](https://www.lovci-slev.cz).*

## 📄 License

**All rights reserved — view-only.** This is a portfolio showcase, not open source.
See **[LICENSE](LICENSE)**. Please don't copy, reuse, or deploy the code.
