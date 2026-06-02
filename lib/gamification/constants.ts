/**
 * Konstanty gamifikace — single source of truth pro tituly, badges a XP rates.
 *
 * Záměrně bez DB závislosti — lze importovat v `"use client"` modulech (UI).
 * Skutečné DB operace v `lib/gamification/engine.ts`.
 *
 * Thresholdy jsou kalibrované pro **CZ realitu** (malá komunita, max teplota ~5°
 * v běžné fázi). Při růstu komunity lze přidat vyšší tituly / badges (snižovat
 * by demoralizovalo dosavadní držitele).
 */

/* ───────── TITULY (levely podle XP) ───────── */

export type TitleKey =
  | "stopar"
  | "slidil"
  | "lovec"
  | "lisak_slev"
  | "vlk_slev"
  | "sokol_slev"
  | "alfa_lovec"
  | "legenda_lovu";

export interface Title {
  key: TitleKey;
  name: string;
  emoji: string;
  minXp: number;
  /** Krátký popis pro tooltip / level-up overlay. */
  flavor: string;
  /** Tailwind border / accent color pro avatar flair. */
  color: string;
  /** Privilegia, která tento titul odemkne. */
  privileges: string[];
}

export const TITLES: readonly Title[] = [
  {
    key: "stopar",
    name: "Stopař",
    emoji: "🐾",
    minXp: 0,
    flavor: "Hledáš první stopy. Vítej ve smečce.",
    // Všechny tituly mají uniformní `border-border` (default theme color) —
    // barevné bordery (amber, emerald, slate, …) měly nestejnou perceptual
    // brightness, takže Slídil/Lovec/Lišák opticky vyskakovaly nad ostatní
    // i při stejné opacitě. Identitu titulu nese emoji + jméno + flavor +
    // privilegia, ne barva rámu.
    color: "border-border",
    privileges: [],
  },
  {
    key: "slidil",
    name: "Slídil",
    emoji: "👀",
    minXp: 25,
    flavor: "Začínáš čmuchat — nic ti neunikne.",
    color: "border-border",
    privileges: ["Komentování bez moderation review"],
  },
  {
    key: "lovec",
    name: "Lovec",
    emoji: "🏹",
    minXp: 100,
    flavor: "Klasik. Lovíš slevy s jistotou.",
    color: "border-border",
    privileges: ['Hlas „vypršelo" má váhu 1.5×'],
  },
  {
    key: "lisak_slev",
    name: "Lišák slev",
    emoji: "🦊",
    minXp: 300,
    flavor: "Mazaný. Najdeš i schované úlovky.",
    color: "border-border",
    privileges: ["Barevný username v komentářích"],
  },
  {
    key: "vlk_slev",
    name: "Vlk slev",
    emoji: "🐺",
    minXp: 750,
    flavor: "Vedeš smečku. Tvoje dealy mluví za tebe.",
    color: "border-border",
    privileges: ["Dealy publikovány bez moderation queue"],
  },
  {
    key: "sokol_slev",
    name: "Sokol slev",
    emoji: "🦅",
    minXp: 2500,
    flavor: "Ostříží zrak — slevu vidíš dřív než ostatní.",
    color: "border-border",
    privileges: ["Účast v hlasování o nových features (kvartál)"],
  },
  {
    key: "alfa_lovec",
    name: "Alfa lovec",
    emoji: "🦁",
    minXp: 7500,
    flavor: "Vrchol smečky. Tvůj hlas má váhu zlata.",
    color: "border-border",
    privileges: ["Custom badge u username"],
  },
  {
    key: "legenda_lovu",
    name: "Legenda lovu",
    emoji: "👑",
    minXp: 20000,
    flavor: "Mýtus. Vyprávějí o tobě u táboráku.",
    color: "border-border",
    privileges: ["End-game — máš všechno, co lovec může mít"],
  },
] as const;

/** Vrátí aktuální titul pro dané XP. Vždy vrací validní titul (nikdy null). */
export function titleForXp(xp: number): Title {
  // Iterujeme od nejvyššího — vrátíme první match.
  for (let i = TITLES.length - 1; i >= 0; i--) {
    if (xp >= TITLES[i].minXp) return TITLES[i];
  }
  return TITLES[0];
}

/** Vrátí další titul (pro progress bar), nebo null pokud user je už na max. */
export function nextTitle(xp: number): Title | null {
  return TITLES.find((t) => t.minXp > xp) ?? null;
}

/* ───────── BADGES (odznaky) ───────── */

export type BadgeKey =
  // Úlovky (počet publikovaných dealů)
  | "prvni_krev"
  | "smecka"
  | "ostrileny"
  | "marsal_lovu"
  | "trofejova_sin"
  // Trofeje (teplota dealu)
  | "doutnajici_stopa"
  | "horici_ulovek"
  | "diamant_v_prachu"
  | "korunovany_ulovek"
  | "bestie"
  // Komunita
  | "hlas_smecky"
  | "hlasatel"
  | "mentor"
  | "prava_ruka"
  | "diplomat"
  // Speciální
  | "bleskovy_zasah"
  | "pohranicnik"
  | "cestovatel"
  | "selma_na_stope"
  | "usvitny_lovec"
  | "lovec_stinu"
  | "stalice"
  | "vytrvalec"
  | "stara_skola"
  // Časově omezené (eventy)
  | "lovec_tydne"
  | "lovec_mesice"
  // Vyznamenání (doživotní statusy — nezískává se XP)
  | "lovec_zakladatel";

export type BadgeCategory =
  | "ulovky"
  | "trofeje"
  | "komunita"
  | "specialni"
  | "eventy"
  | "vyznamenani";

export interface Badge {
  key: BadgeKey;
  name: string;
  emoji: string;
  desc: string;
  category: BadgeCategory;
  /** Některé badges mají numerický práh (dealCount, temperature, …). */
  threshold?: number;
}

export const BADGES: Record<BadgeKey, Badge> = {
  // ─── Úlovky (počet publikovaných dealů) ───
  prvni_krev:    { key: "prvni_krev",    name: "První krev",      emoji: "🥇", desc: "Tvůj 1. publikovaný deal.",                       category: "ulovky",    threshold: 1   },
  smecka:        { key: "smecka",        name: "Smečka",          emoji: "🐺", desc: "5 publikovaných dealů — už nelovíš sám.",         category: "ulovky",    threshold: 5   },
  ostrileny:     { key: "ostrileny",     name: "Ostřílený",       emoji: "🏹", desc: "25 publikovaných dealů.",                          category: "ulovky",    threshold: 25  },
  marsal_lovu:   { key: "marsal_lovu",   name: "Maršál lovu",     emoji: "🎖️", desc: "100 publikovaných dealů.",                         category: "ulovky",    threshold: 100 },
  trofejova_sin: { key: "trofejova_sin", name: "Trofejová síň",   emoji: "🏆", desc: "500 publikovaných dealů. Tvé jméno žije v legendách.", category: "ulovky", threshold: 500 },

  // ─── Trofeje (teplota dealu) ───
  doutnajici_stopa:  { key: "doutnajici_stopa",  name: "Doutnající stopa", emoji: "🌡️", desc: "Tvůj deal dosáhl 5°.",   category: "trofeje", threshold: 5   },
  horici_ulovek:     { key: "horici_ulovek",     name: "Hořící úlovek",    emoji: "🔥", desc: "Tvůj deal dosáhl 10°.",  category: "trofeje", threshold: 10  },
  diamant_v_prachu:  { key: "diamant_v_prachu",  name: "Diamant v prachu", emoji: "💎", desc: "Tvůj deal dosáhl 25°.",  category: "trofeje", threshold: 25  },
  korunovany_ulovek: { key: "korunovany_ulovek", name: "Korunovaný úlovek", emoji: "👑", desc: "Tvůj deal dosáhl 50°.",  category: "trofeje", threshold: 50  },
  bestie:            { key: "bestie",            name: "Bestie",           emoji: "🐉", desc: "Tvůj deal dosáhl 100°. Mýtický úlovek.", category: "trofeje", threshold: 100 },

  // ─── Komunita ───
  hlas_smecky: { key: "hlas_smecky", name: "Hlas smečky", emoji: "💬", desc: "Tvůj 1. komentář.",                                category: "komunita", threshold: 1   },
  hlasatel:    { key: "hlasatel",    name: "Hlasatel",    emoji: "📢", desc: "100 komentářů.",                                   category: "komunita", threshold: 100 },
  mentor:      { key: "mentor",      name: "Mentor",      emoji: "🎓", desc: "10 komentářů s 5+ hlasy — komunita ti naslouchá.", category: "komunita", threshold: 10  },
  prava_ruka:  { key: "prava_ruka",  name: "Pravá ruka",  emoji: "🤝", desc: "25 hlasů na tvé komentáře.",                       category: "komunita", threshold: 25  },
  diplomat:    { key: "diplomat",    name: "Diplomat",    emoji: "🕊️", desc: "50+ komentářů a 0 reportů na hate.",                category: "komunita", threshold: 50  },

  // ─── Speciální ───
  bleskovy_zasah: { key: "bleskovy_zasah", name: "Bleskový zásah", emoji: "⚡",  desc: "Tvůj deal dosáhl 5°+ za méně než 24 hodin.", category: "specialni" },
  pohranicnik:    { key: "pohranicnik",    name: "Pohraničník",    emoji: "🇩🇪", desc: "10 dealů z Německa.",                          category: "specialni", threshold: 10 },
  cestovatel:     { key: "cestovatel",     name: "Cestovatel",     emoji: "🌍", desc: "Dealy z 5 různých zemí (`fromAbroad`).",       category: "specialni", threshold: 5 },
  selma_na_stope: { key: "selma_na_stope", name: "Šelma na stopě", emoji: "🔍", desc: 'Pět reportů „vypršelo" potvrzených komunitou.',  category: "specialni", threshold: 5 },
  usvitny_lovec:  { key: "usvitny_lovec",  name: "Úsvitný lovec",  emoji: "🌅", desc: "Top 10 % dealů přidaných před 7:00.",           category: "specialni" },
  lovec_stinu:    { key: "lovec_stinu",    name: "Lovec stínů",    emoji: "🌙", desc: "Top 10 % dealů přidaných po 22:00.",            category: "specialni" },
  stalice:        { key: "stalice",        name: "Stálice",        emoji: "📅", desc: "30 dní login streak.",                          category: "specialni", threshold: 30 },
  vytrvalec:      { key: "vytrvalec",      name: "Vytrvalec",      emoji: "🔥", desc: "100 dní login streak.",                         category: "specialni", threshold: 100 },
  stara_skola:    { key: "stara_skola",    name: "Stará škola",    emoji: "🎖️", desc: "1 rok od registrace v komunitě.",                category: "specialni" },

  // ─── Eventy (časově omezené, leaderboard) ───
  lovec_tydne:  { key: "lovec_tydne",  name: "Lovec týdne",  emoji: "🏆", desc: "Top 3 v týdenním žebříčku XP.",  category: "eventy" },
  lovec_mesice: { key: "lovec_mesice", name: "Lovec měsíce", emoji: "🏆", desc: "Top 3 v měsíčním žebříčku XP.", category: "eventy" },

  // ─── Vyznamenání (doživotní statusy mimo XP) ───
  lovec_zakladatel: {
    key: "lovec_zakladatel",
    name: "Lovec Zakladatel",
    emoji: "🏹", // fallback; reálný vizuál je SVG zlatý šíp v `<FounderBadge />`
    desc: "Vystřelil zlatý šíp jako jeden z prvních lovců — pomohl rozjet revír lovci-slev.cz. Doživotní status, max 25 členů.",
    category: "vyznamenani",
  },
} as const;

/** Pole badges seskupené podle kategorie — pro UI „badge wall". */
export const BADGES_BY_CATEGORY: Record<BadgeCategory, Badge[]> = {
  vyznamenani: [BADGES.lovec_zakladatel],
  ulovky:    [BADGES.prvni_krev, BADGES.smecka, BADGES.ostrileny, BADGES.marsal_lovu, BADGES.trofejova_sin],
  trofeje:   [BADGES.doutnajici_stopa, BADGES.horici_ulovek, BADGES.diamant_v_prachu, BADGES.korunovany_ulovek, BADGES.bestie],
  komunita:  [BADGES.hlas_smecky, BADGES.hlasatel, BADGES.mentor, BADGES.prava_ruka, BADGES.diplomat],
  specialni: [BADGES.bleskovy_zasah, BADGES.pohranicnik, BADGES.cestovatel, BADGES.selma_na_stope, BADGES.usvitny_lovec, BADGES.lovec_stinu, BADGES.stalice, BADGES.vytrvalec, BADGES.stara_skola],
  eventy:    [BADGES.lovec_tydne, BADGES.lovec_mesice],
};

export const CATEGORY_NAMES: Record<BadgeCategory, string> = {
  vyznamenani: "Vyznamenání",
  ulovky:    "Úlovky",
  trofeje:   "Trofeje",
  komunita:  "Komunita",
  specialni: "Speciální",
  eventy:    "Eventy",
};

/** Limit pro Lovce Zakladatele — auto-award se zastaví po dosažení tohoto čísla. */
export const FOUNDER_LIMIT = 25;

/* ───────── XP RATES (kolik XP za co) ───────── */

export const XP = {
  /** Author přidal nový kandidát do queue. */
  DEAL_PROPOSED: 3,
  /** Deal byl publikován — nejdůležitější aktivita platformy.
   *  Hodnota zvýšena z 15 → 50 (2026-05-10) — odpovídá realitě, že přidat
   *  hodnotný deal = víc úsilí než napsat komentář či hlas. */
  DEAL_PUBLISHED: 50,
  /** Tvůj deal dostal upvote. */
  DEAL_UPVOTED: 1,
  /** Tvůj deal dostal downvote. */
  DEAL_DOWNVOTED: -1,
  /** Hlasoval jsi kladně na cizí deal — odměna pro voter-a (+1 XP).
   *  Down-vote NEodměňujeme (anti-farming + chceme podpořit pozitivní
   *  feedback na slevy, ne hate-voting). Self-vote se vůbec nestane
   *  (filtrováno v `onDealVoted` přes `dealAuthorId === voterId`). */
  VOTE_CAST: 1,
  /** Komentář publikován — base reward.
   *  Hodnota zvýšena z 2 → 10 (2026-05-10) — užitečný komentář má hodnotu,
   *  +1/-1 podle hlasů ostatních dál upravuje viz `COMMENT_UPVOTED`. */
  COMMENT_CREATED: 10,
  /** Tvůj komentář dostal upvote (+1 XP autorovi). Stejný model jako Deal. */
  COMMENT_UPVOTED: 1,
  /** Tvůj komentář dostal downvote (-1 XP autorovi). */
  COMMENT_DOWNVOTED: -1,
  /** Login streak (uděleno po 7 dnech). */
  STREAK_WEEK: 15,
  /** 30 dní streak. */
  STREAK_MONTH: 50,
  /** 100 dní streak. */
  STREAK_HUNDRED: 200,
} as const;

/** Teplotní milníky a odpovídající XP odměna autorovi. Mapování na temperature badges. */
export const TEMPERATURE_MILESTONES: ReadonlyArray<{ temp: number; xp: number; badge: BadgeKey }> = [
  { temp: 5,   xp: 20,  badge: "doutnajici_stopa" },
  { temp: 10,  xp: 40,  badge: "horici_ulovek" },
  { temp: 25,  xp: 100, badge: "diamant_v_prachu" },
  { temp: 50,  xp: 250, badge: "korunovany_ulovek" },
  { temp: 100, xp: 500, badge: "bestie" },
] as const;

/** Mapování badge na "deal count" prahy (počet publikovaných dealů). */
export const DEAL_COUNT_BADGES: ReadonlyArray<{ count: number; badge: BadgeKey }> = [
  { count: 1,   badge: "prvni_krev" },
  { count: 5,   badge: "smecka" },
  { count: 25,  badge: "ostrileny" },
  { count: 100, badge: "marsal_lovu" },
  { count: 500, badge: "trofejova_sin" },
] as const;

/** Mapování badge na "comment count" prahy. */
export const COMMENT_COUNT_BADGES: ReadonlyArray<{ count: number; badge: BadgeKey }> = [
  { count: 1,   badge: "hlas_smecky" },
  { count: 100, badge: "hlasatel" },
] as const;
