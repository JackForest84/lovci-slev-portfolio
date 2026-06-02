import { z } from "zod";

/**
 * Validace `Deal.imageUrl` při create / update.
 *
 * **Pravidlo:** povolené je jen
 *   (a) prázdná hodnota (null / undefined / ""), NEBO
 *   (b) lokální cesta `/uploads/deals/{filename}.webp` (jen WebP, jen bezpečné
 *       znaky filename, žádné `..`, žádný query, žádný hash).
 *
 * **Důvod:** od `2026-05-08` auto-download v `/api/fetch-meta`
 * + manuální upload v `/api/uploads/deals` ukládají hero obrázek lokálně.
 * Externí URL by se do nového dealu neměla dostat — ani přes přímou editaci
 * formuláře, ani přes API call (admin nemůže obejít validaci ručním PATCH).
 *
 * **Stávající dealy** s externí URL (created < 2026-05-08) neporušíme —
 * toto schema běží pouze na CREATE / UPDATE vstupu, retroaktivně se nic
 * neaktualizuje. Pokud admin upraví `imageUrl` u staršího dealu, musí
 * nahrát novou lokální verzi (záměr).
 */
const LOCAL_DEAL_IMAGE_RE = /^\/uploads\/deals\/[a-zA-Z0-9_.-]+\.webp$/;

export const dealImageUrlSchema = z
  .string()
  .max(2000, "URL obrázku je příliš dlouhá.")
  .refine(
    (v) => v === "" || LOCAL_DEAL_IMAGE_RE.test(v),
    {
      message:
        'Obrázek musí být nahrán u nás na server. Použij tlačítko „Nahrát obrázek" nebo nech vyplnit automaticky z odkazu.',
    },
  );

/**
 * Galerie obrázků dealu — array max 5 položek, každá s lokální URL,
 * `position` (0..4 unique per deal — ale validujeme jen rozsah, ne unique)
 * a `isPrimary` flagem.
 *
 * Server po přijetí ještě **normalizuje** — vynutí `position` 0..4 podle
 * pořadí v poli (klient může poslat libovolné, atomicky se přepíše),
 * a vynutí přesně **jeden** isPrimary=true (pokud žádný flag, vezme se
 * první položka).
 */
export const dealImageItemSchema = z.object({
  url: z
    .string()
    .max(2000)
    .refine((v) => LOCAL_DEAL_IMAGE_RE.test(v), {
      message: "Obrázek musí být lokální (/uploads/deals/...webp).",
    }),
  position: z.number().int().min(0).max(4),
  isPrimary: z.boolean().optional().default(false),
});

export const dealImagesArraySchema = z
  .array(dealImageItemSchema)
  .max(5, "Maximálně 5 obrázků na deal.");

/**
 * Bezpečné volitelné DateTime pole.
 *
 * Proč vlastní schéma místo `z.coerce.date().optional().nullable()`?
 *   `z.coerce.date()` internally volá `new Date(value)`, a v JS platí:
 *     new Date(0)     → 1970-01-01  (Unix epoch!)
 *     new Date(false) → 1970-01-01
 *   Tzn. pokud by jakékoliv místo (admin, zlý klient, špatně spojená data)
 *   poslalo `expiresAt: 0` nebo `expiresAt: false`, Zod by to tiše přijal
 *   a uložil 1.1.1970 → cron `/api/internal/expire-deals` by deal okamžitě
 *   označil jako vypršelý. Tento bug byl pozorován v produkci — viz
 *
 *
 * Tato varianta:
 *   - undefined / null / "" / 0 / false  → null (žádná datumová hodnota)
 *   - ISO string / Date               → přes z.coerce.date() na Date
 *   - invalid date (NaN)              → ZodError s čitelnou zprávou
 *   - epoch-0 ± den                   → ZodError (ochrana proti nechtěné coerci)
 */
const optionalDate = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string" && value.trim() === "") return null;
    // Strictní obrana proti new Date(0)/new Date(false) (1.1.1970 = epoch 0).
    if (value === 0 || value === false) return null;
    return value;
  },
  // POZOR: pořadí v unii je záměrné. `z.coerce.date()` by `null`
  // zkoerceoval na `new Date(null)` → 1.1.1970 a prošel by bez chyby.
  // `z.null()` MUSÍ být první, aby null spadl sem a ne do coerce větve.
  z
    .union([z.null(), z.coerce.date()])
    .refine(
      (d) => {
        if (d === null) return true;
        if (Number.isNaN(d.getTime())) return false;
        // Cokoliv před rokem 2000 označíme za podezřelé — uživatel nikdy
        // nechce "platí do 1970". Pravděpodobně se jedná o epoch-coerci.
        return d.getTime() > new Date("2000-01-01").getTime();
      },
      { message: "Neplatné datum (musí být po roce 2000)" },
    ),
);

export const dealCreateSchema = z.object({
  title: z.string().min(10, "Název musí mít alespoň 10 znaků").max(80, "Název může mít maximálně 80 znaků"),
  url: z.string().url("Musí být platná URL stránky obchodu"),
  description: z.string().min(20, "Popis by měl být detailnější"),
  currentPrice: z.number().min(0, "Cena nemůže být záporná").transform((v) => Math.round(v)).optional().nullable(),
  originalPrice: z.number().min(0, "Původní cena nemůže být záporná").transform((v) => Math.round(v)).optional().nullable(),
  imageUrl: dealImageUrlSchema.optional(),
  // Galerie max 5 obrázků (vedle stávajícího `imageUrl`, který zůstává jako
  // rychlý fallback pro listing). Pokud client pošle `images`, vytvoří se
  // DealImage records v transakci. Kompatibilita: starší klienti pošlou
  // jen `imageUrl` a nic se nerozbije.
  images: dealImagesArraySchema.optional(),
  couponCode: z.string().max(50, "Kód kupónu je příliš dlouhý").optional().nullable(),
  isLocal: z.boolean().optional(),
  fromGermany: z.boolean().optional(),
  fromAbroad: z.boolean().optional(),
  startsAt: optionalDate.optional(),
  expiresAt: optionalDate.optional(),
  categoryId: z.string().uuid("Neplatná kategorie").optional(),
  storeId: z.string().uuid("Neplatný obchod").optional(),
  newStoreName: z.string().min(2, "Název obchodu je příliš krátký").max(100).optional(),
});

// PATCH /api/deals/[id] — všechna pole volitelná, omezené délky
export const dealUpdateSchema = z.object({
  title: z.string().min(10, "Název musí mít alespoň 10 znaků").max(80, "Název může mít maximálně 80 znaků").optional(),
  url: z.string().url("Musí být platná URL stránky obchodu").optional(),
  description: z.string().min(20, "Popis by měl být detailnější").optional(),
  currentPrice: z.number().min(0, "Cena nemůže být záporná").transform((v) => Math.round(v)).optional().nullable(),
  originalPrice: z.number().min(0, "Původní cena nemůže být záporná").transform((v) => Math.round(v)).optional().nullable(),
  // Update path: pokud admin nepošle `imageUrl`, ponechá se (i externí URL u
  // starého dealu). Pokud pošle, musí být lokální (přes auto-download nebo
  // manuální upload) — viz `dealImageUrlSchema` JSDoc.
  imageUrl: dealImageUrlSchema.optional().nullable(),
  // Galerie max 5 obrázků v EDIT módu (parita s dealCreateSchema). Pokud
  // klient pošle `images` array, server REPLACE (smaže staré DealImage
  // pro tento dealId a vytvoří nové podle pořadí). Bez images = beze změny.
  images: dealImagesArraySchema.optional(),
  couponCode: z.string().max(50, "Kód kupónu je příliš dlouhý").optional().nullable(),
  fromGermany: z.boolean().optional(),
  fromAbroad: z.boolean().optional(),
  startsAt: optionalDate.optional(),
  expiresAt: optionalDate.optional(),
  categoryId: z.string().uuid("Neplatná kategorie").optional().nullable(),
  storeId: z.string().uuid("Neplatný obchod").optional().nullable(),
  newStoreName: z.string().min(2, "Název obchodu je příliš krátký").max(100).optional(),
});

// POST /api/deals/queue — admin ruční přidání do review fronty (DealCandidate)
export const dealQueueSchema = z.object({
  title: z.string().min(1, "Název je povinný.").max(500),
  description: z.string().max(20000).optional().nullable(),
  url: z.string().url("URL je povinná."),
  currentPrice: z.number().min(0).optional().nullable(),
  originalPrice: z.number().min(0).optional().nullable(),
  imageUrl: z.string().max(2000).optional().nullable(),
  merchant: z.string().max(200).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
});
