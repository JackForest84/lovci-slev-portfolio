<div align="center">

<img src="assets/logo-light.png" alt="Lovci-Slev.cz" height="64" />

# Lovci-Slev.cz — komunitní slevový portál

**Reálná komunitní platforma na lov slev — vymyšlená, postavená a provozovaná v jednom člověku, s AI jako engineering týmem.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-FTS-4169E1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/testy-Vitest_%2B_Playwright-6E9F18?logo=vitest&logoColor=white)

🌐 **Živě:** **[www.lovci-slev.cz](https://www.lovci-slev.cz)**

[🇬🇧 English](README.en.md) · **🇨🇿 Čeština**

</div>

> [!IMPORTANT]
> **Tohle je kurátorovaná ukázka kódu k nahlédnutí — ne spustitelná aplikace a ne open source.**
> Obsahuje *vybrané* moduly z privátního komerčního projektu, zveřejněné pro účely portfolia.
> Prosím nekopírovat ani nepoužívat — viz **[LICENSE](LICENSE)**.

---

## Co to je

**Lovci-Slev.cz** je živá komunitní platforma pro sdílení a objevování skutečných slev. Členové přidávají
slevy, komunita je hlasováním řadí podle **„teploty"** a gamifikace odměňuje kvalitní přispěvatele.
Pointa: komunita slevy nejen *hledá* — ona je i *hodnotí*, čímž se ukáže, jestli jde o **skutečnou
slevu, nebo jen marketing prodejce**. Uživatelé si navíc můžou nastavit **hlídače slev („Stopař")**,
které sledují odpovídající nabídky a upozorní in-app, e-mailem nebo přes Telegram.

Je to plnohodnotný produkt — autentizace, moderace, vyhledávání, notifikace, admin centrum,
automatická kontrola cen, SEO — postavený a provozovaný jako reálná služba
(Cloudflare + PM2 cluster + PostgreSQL).

## 🧭 Jak stavím — moje role

Vymyslím produkt a vlastním celý systém kolem něj. **To, co přináším, není ručně psaný kód — je to
nápad, architektura, infrastruktura, záchranné sítě a odpovědnost.** AI je můj engineering tým; mojí
prací je nasměrovat ho správně a zajistit, že výsledek je správný, bezpečný a vratný.

> **Ať kód píše člověk, nebo AI, chybují oba.**
> Důležité je *to nastavení okolo*: aby se chyba odhalila a aby šla vrátit (rollback).
> Celkové nastavení je důležitější než hard-skill znalost kódu.

- **Vize & produkt.** Přináším nápad a *proč* — tady komunitu, která slevy nejen *hledá*, ale i *hodnotí*, abys poznal skutečnou slevu od marketingu prodejce.
- **Navrhnu, pak deleguju.** Vypracuju technický návrh a odsouhlasím ho; AI (s SSH přístupem) ho implementuje podle plánu.
- **Vlastním záchrannou síť.** Infrastruktura, zálohy, rollbacky, monitoring, dokumentace a testovací prostředí pro kritické změny — aby se selhání odhalila a dala vrátit.
- **Ověřuju všemi dostupnými prostředky.** Jsem tester a poslední linie obrany: revize, spuštění, audit a rozhodnutí, co půjde ven.
- **Re-audit u každého nového modelu.** Každý silnější AI model je impuls projet celý projekt, opravit, co najde, a zvednout laťku.
- **V obraze a u kormidla.** AI řeší většinu provozu, ale já zůstávám informován a dělám klíčová rozhodnutí — protože odpovědnost je jen moje.

**Tenhle projekt je i můj proof of concept.** Netvrdím jen, že tahle cesta funguje — provozuju na ní
reálný veřejný produkt, pod svým jménem. Sázím na to svou pověst: jestli nemám pravdu, rozbije se to —
veřejně. Zatím drží. 🙂

**V čem jsem dobrý:** najít funkční řešení, přijmout odpovědnost, dotáhnout to do konce a poradit si,
když se něco rozbije. **Infrastruktura, automatizace, orchestrace AI a provoz** jsou mé domácí hřiště.

## 📸 Náhledy

| Domovská stránka | Detail slevy |
|:---:|:---:|
| ![Domovská stránka](assets/screen-home.png) | ![Detail slevy](assets/screen-deal.png) |
| **Kořist — gamifikace** | **Admin centrum** |
| ![Kořist](assets/screen-gamification.png) | ![Admin centrum](assets/screen-admin.png) |

## ✨ Funkce

- 🏷️ **Slevy** s cenou / původní cenou / automaticky spočítanou slevou, galerií obrázků, kupóny, obchodem & kategorií
- 🌡️ **Komunitní hlasování** → řazení podle „teploty"; vlákna komentářů s vlastním hlasováním
- 🎮 **Gamifikace** — XP, tituly/levely, odznaky, žebříček (s ochranou proti farmení)
- 🐾 **Stopař (hlídače slev)** — klíčové slovo + filtry cena/obchod/kategorie, real-time match worker, notifikace více kanály
- 🛡️ **Automatická moderace obsahu** — engine na vulgarity/závažnost odolný vůči obcházení (leetspeak, homoglyfy, diakritika)
- 🔎 **Fulltextové vyhledávání** přes PostgreSQL `tsvector` / `tsquery`
- 🔔 **Notifikace** — in-app, e-mail (Resend), Telegram bot
- 🧑‍💼 **Admin centrum** — moderační fronta, analytika, review robotích kandidátů, schvalování cen
- 🤖 **Bot na kontrolu cen** — pravidelně přepočítává živé ceny a hlásí rozdíly/vypršelé slevy
- 🚀 **SEO** — JSON-LD strukturovaná data, dynamické OG obrázky, sitemap, ingest

## 🛠️ Technologie

| Oblast | Stack |
|---|---|
| Framework | **Next.js 16** (App Router, RSC), **React 19**, **TypeScript** (`strict`) |
| Data | **Prisma 7** + **PostgreSQL** (driver adapter, fulltext, ~30 modelů) |
| UI | **Tailwind CSS**, Radix primitives, TipTap editor, ručně psané SVG grafy |
| Auth | **JWT** (`jose`, HS256) + DB session, **bcrypt**, 2FA pro adminy |
| Validace | **Zod** na každé vstupní hranici |
| Infra / provoz | Cloudflare, **PM2** cluster, cron workery, **Sentry**, **Resend** |
| Kvalita | **Vitest** (unit) + **Playwright** (e2e), ESLint |

## 🏗️ Architektura (zhruba)

```mermaid
flowchart LR
  U([Uživatelé]) --> CF[Cloudflare]
  CF --> APP["Next.js App Router<br/>(PM2 cluster)"]
  APP --> DB[("PostgreSQL<br/>fulltext")]
  APP --> RS[Resend e-mail]
  APP --> TG[Telegram bot]
  APP --> SE[Sentry]
  CRON["Cron workery<br/>(match · notify · ceny)"] --> APP
```

## 🔍 Co je uvnitř produktu

> Ukázka inženýrství uvnitř produktu. Kód implementuje AI; já ho navrhuju, audituju a vlastním.
> Komentáře jsou v češtině (jazyk produktu).

### 🔒 Bezpečnost & robustnost
- **[`lib/url-safety.ts`](lib/url-safety.ts)** — obrana proti SSRF: resolvuje DNS a ověřuje **každou** vrácenou adresu (privátní/loopback/link-local/CGNAT, IPv4-mapped IPv6), re-validace po redirectech.
- **[`lib/image-fetch.ts`](lib/image-fetch.ts)** — zpevněný pipeline na vzdálené obrázky: timeout + streamovaný byte-limit, kontrola magic bytes, re-encode přes `sharp` (strip EXIF), strukturované chybové kódy.
- **[`lib/json-ld.ts`](lib/json-ld.ts)** + **[`lib/sanitize-html.ts`](lib/sanitize-html.ts)** — obrana proti XSS: escaping `</script>` v JSON-LD a allow-list sanitizace HTML.
- **[`lib/auth.ts`](lib/auth.ts)** · **[`lib/authz.ts`](lib/authz.ts)** · **[`lib/internal-auth.ts`](lib/internal-auth.ts)** — JWT + klouzavé DB session, kontrola banu na každý request, role guardy, konstantní porovnání tokenů.

### 🗄️ Datový model & integrita
- **[`prisma/schema.prisma`](prisma/schema.prisma)** — pečlivě dokumentované schéma ~30 modelů: záměrné cascade vs. set-null, účelové složené indexy, dokumentovaná denormalizace, fulltext přes `tsvector` trigger.
- **[`lib/deal-delete.ts`](lib/deal-delete.ts)** + **[`app/api/deals/[id]/report-expired/route.ts`](app/api/deals/%5Bid%5D/report-expired/route.ts)** — atomické transakce držící denormalizované countery konzistentní; odolné vůči race (`count()` přepočet, ošetření P2002).
- **[`lib/validators/deal.ts`](lib/validators/deal.ts)** — Zod schémata vč. obranného `optionalDate`, který brání reálnému bugu s coercí `new Date(0)` → 1970.

### 🧠 Algoritmy
- **[`lib/moderation/normalize.ts`](lib/moderation/normalize.ts)** + **[`match.ts`](lib/moderation/match.ts)** — normalizace textu (homoglyfy, leetspeak, diakritika, collapse opakování) + matcher závažnosti odolný vůči obfuskaci.
- **[`lib/stopar/build-tsquery.ts`](lib/stopar/build-tsquery.ts)** — staví injection-safe `to_tsquery` text z klíčových slov uživatele (režimy ALL / ANY / EXACT fráze).
- **[`lib/gamification/engine.ts`](lib/gamification/engine.ts)** + **[`constants.ts`](lib/gamification/constants.ts)** — XP / tituly / odznaky s idempotentním udělováním (anti-farming) a fail-safe wrappery, které nikdy neshodí primární akci.

### 🎨 Frontend & přístupnost
- **[`lib/use-focus-trap.ts`](lib/use-focus-trap.ts)** — focus-trap hook bez závislostí (ESC, návrat focusu, ref-stable callbacky) napříč všemi modály.

### ✅ Testy
- **[`tests/unit/`](tests/unit/)** — Vitest unit testy na nejzáludnější čistou logiku: normalizace moderace, prahy gamifikace, stavba FTS dotazu, výpočet cen a regrese epoch-0 data.

## ✅ Standardy, které nastavuju a kontroluju

> Kód implementuje AI; tohle jsou laťky, které vyžaduju a ověřuju.

- **Striktní TypeScript** všude; `any` prakticky chybí.
- **Zod validace** na každé vstupní hranici; explicitní ošetření chyb místo tichého selhání.
- **Defense-in-depth bezpečnost** — vrstvená auth, ochrana SSRF & XSS, konstantní porovnání tajemství, fail-closed webhooky.
- **Atomické datové invarianty** — denormalizované countery udržované uvnitř `$transaction`.
- **Testováno & auditováno** — unit + e2e testy a codebase prošla cíleným bezpečnostním/kvalitativním auditem (XSS, datová integrita, přesnost cen).
- **Dokumentovaný záměr** — komentáře vysvětlují *proč*, často s odkazem na produkční incident, který rozhodnutí vyvolal.

## 👤 O autorovi

> **Jakub Forejt** — solo builder & product owner
> Navrhuju produkt, stavím a provozuju infrastrukturu a řídím vývoj s **AI jako implementačním enginem** — testuju, rozhoduju a vlastním výsledek od A do Z. Lovci-Slev.cz jsem chtěl postavit roky; v roce 2026 jsem to s AI jako akcelerátorem konečně zvládl sám.
>
> 📫 **[jakub@forejt.it](mailto:jakub@forejt.it)**

*Lovci-Slev.cz je reálný, běžící produkt — podívej se živě na [www.lovci-slev.cz](https://www.lovci-slev.cz).*

## 📄 Licence

**Všechna práva vyhrazena — jen k nahlédnutí.** Tohle je ukázka portfolia, ne open source.
Viz **[LICENSE](LICENSE)**. Prosím nekopírovat, nepoužívat ani nedeployovat.
