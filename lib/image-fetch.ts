/**
 * Image processing pipeline pro hero obrázky dealů.
 *
 * Jedna funkce sloužící dvěma flow:
 *   1) Auto-download v `/api/fetch-meta` — server stahuje cizí URL získanou
 *      z OG `<meta>` tagu, processuje, ukládá lokálně.
 *   2) Manuální upload v `/api/uploads/deals` — uživatel poslal `File`
 *      přímo z formuláře.
 *
 * Společný pipeline:
 *   Buffer → sharp.metadata() (magic-byte + format check) → resize+webp
 *   → atomic write do `public/uploads/deals/`. Žádný originální filename
 *   se neukládá; název generován z `userId + nanoid`.
 *
 * Bezpečnostní invarianty (vynutíme všechny):
 *   - Vstup buffer nikdy neukládáme tak jak je — vždy re-encode přes sharp
 *     (tím jakákoliv polymorfní past `image/png` s HTML payload zmizí).
 *   - SVG/HTML/XML/PDF: sharp.metadata().format vrátí cokoliv mimo
 *     {jpeg, png, webp, gif, avif} → reject.
 *   - Max bytes po stáhnutí (auto) i před sharpem (manual): 10 MB.
 *   - Filename: regex-safe `${userId}-${random}.webp`.
 *   - Atomic write: `.tmp` → rename na finální `.webp`.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { isUrlSafe } from "./url-safety";

/* ────────── Konfigurace (single source of truth) ────────── */

export const DEAL_IMAGE_PUBLIC_PREFIX = "/uploads/deals";
export const CONTENT_IMAGE_PUBLIC_PREFIX = "/uploads/content";

/** Kam ukládat — `deals` pro hero/galerii dealu, `content` pro rich-editor
 *  body komentářů a deal description. Stejný pipeline (sharp re-encode →
 *  WebP), liší se jen target adresář a public prefix. */
export type UploadKind = "deals" | "content";

const UPLOAD_TARGETS: Record<
  UploadKind,
  { absoluteDir: string; publicPrefix: string }
> = {
  deals: {
    absoluteDir: path.join(process.cwd(), "public", "uploads", "deals"),
    publicPrefix: DEAL_IMAGE_PUBLIC_PREFIX,
  },
  content: {
    absoluteDir: path.join(process.cwd(), "public", "uploads", "content"),
    publicPrefix: CONTENT_IMAGE_PUBLIC_PREFIX,
  },
};

const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 8000;
const RESIZE_MAX = 1200;
const WEBP_QUALITY = 82;
// GIF / AVIF záměrně odebrány — GIF kvůli zastaralému formátu a animacím
// (sharp animace neresizuje per default; web tak jako tak chce statický
// obrázek), AVIF kvůli marginálnímu use case + tenkému support v desktop
// editorech. Pokud uživatel pošle GIF, sharp dekóduje první frame, ale
// metadata.format vrátí "gif" → reject.
const ALLOWED_RASTER_FORMATS = new Set(["jpeg", "png", "webp"]);

/* ────────── Veřejný typ ────────── */

export interface ProcessedImage {
  /** Lokální veřejná URL (`/uploads/deals/...webp`). */
  url: string;
  /** Velikost finálního WebP souboru v bytech. */
  bytes: number;
}

/** Třídění chyb pro telemetry / smysluplné error messages. */
export type ImageFetchErrorCode =
  | "URL_UNSAFE"
  | "FETCH_FAILED"
  | "FETCH_REDIRECT"
  | "FETCH_TIMEOUT"
  | "FETCH_TOO_LARGE"
  | "FETCH_BAD_STATUS"
  | "DECODE_FAILED"
  | "FORMAT_NOT_ALLOWED"
  | "NOT_AN_IMAGE" // server vrátil HTML/JSON/jiný non-image content type
  | "WRITE_FAILED";

export class ImageFetchError extends Error {
  constructor(
    public code: ImageFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImageFetchError";
  }
}

/* ────────── Storage ────────── */

async function ensureUploadDir(kind: UploadKind) {
  await fs.mkdir(UPLOAD_TARGETS[kind].absoluteDir, { recursive: true });
}

/**
 * Generuje bezpečný filename — `${userId}-${nonce}.webp`.
 * userId je UUID nebo CUID, nonce 16 hex (8B random) → kolize prakticky vyloučené.
 * Nikdy neobsahuje uživatelský filename.
 */
function buildFilename(userId: string): string {
  // userId čistíme od case kdyby obsahoval cokoliv mimo a-z0-9-_
  const safeUid = userId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "anon";
  const nonce = randomBytes(8).toString("hex");
  return `${safeUid}-${nonce}.webp`;
}

/**
 * Atomic write — zápis do `.tmp` + `rename` na finální cestu. Pokud crash
 * uprostřed, zůstane jen `.tmp` (které stejně později smetá lazy cleanup,
 * pokud bychom ho přidali — pro teď zanedbatelné).
 */
async function atomicWrite(absolutePath: string, data: Buffer): Promise<void> {
  const tmpPath = `${absolutePath}.tmp`;
  await fs.writeFile(tmpPath, data, { mode: 0o644 });
  await fs.rename(tmpPath, absolutePath);
}

/* ────────── Pipeline ────────── */

/**
 * Zpracuje vstupní buffer — magic-byte check, resize, WebP, save.
 * Vstup může pocházet z manuálního uploadu i z auto-downloadu.
 *
 * Hází `ImageFetchError` při validním selhání (caller je přemění na 4xx/5xx).
 */
export async function processAndStoreImage(
  buffer: Buffer,
  userId: string,
  kind: UploadKind = "deals",
): Promise<ProcessedImage> {
  if (buffer.length > MAX_INPUT_BYTES) {
    throw new ImageFetchError(
      "FETCH_TOO_LARGE",
      `Soubor je příliš velký (max ${MAX_INPUT_BYTES / 1024 / 1024} MB).`,
    );
  }

  // Magic-byte / format check. Sharp dekóduje hlavičku — pokud to není
  // raster image podporovaný formát, vyhodí. Catch + naše chyba.
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer, { failOn: "warning" }).metadata();
  } catch {
    throw new ImageFetchError("DECODE_FAILED", "Soubor se nepodařilo dekódovat jako obrázek.");
  }
  if (!metadata.format || !ALLOWED_RASTER_FORMATS.has(metadata.format)) {
    throw new ImageFetchError(
      "FORMAT_NOT_ALLOWED",
      `Nepodporovaný formát obrázku${metadata.format ? ` (${metadata.format})` : ""}. Povoleno: JPEG, PNG, WebP.`,
    );
  }

  // Re-encode → WebP. `withoutEnlargement` = nezvětšit malé obrázky
  // (zachová původní rozlišení, jen převede formát). `.rotate()` aplikuje
  // EXIF orientation, jinak by se některé telefony ukládaly bokem.
  // Žádný .withMetadata() — strip EXIF / GPS / autorské info.
  let processed: Buffer;
  try {
    processed = await sharp(buffer)
      .rotate()
      .resize(RESIZE_MAX, RESIZE_MAX, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw new ImageFetchError("DECODE_FAILED", "Konverze obrázku selhala.");
  }

  await ensureUploadDir(kind);
  const target = UPLOAD_TARGETS[kind];
  const filename = buildFilename(userId);
  const absolutePath = path.join(target.absoluteDir, filename);
  try {
    await atomicWrite(absolutePath, processed);
  } catch (err) {
    console.error("[image-fetch] write failed:", err);
    throw new ImageFetchError("WRITE_FAILED", "Soubor se nepodařilo uložit.");
  }

  return {
    url: `${target.publicPrefix}/${filename}`,
    bytes: processed.length,
  };
}

/**
 * Stáhne obrázek z cizí URL přes SSRF-safe `fetch` a uloží lokálně.
 *
 * Bezpečnost:
 *   - URL prošla `isUrlSafe` (SSRF blacklist + DNS check).
 *   - `redirect: "manual"` — žádné dvojí validace, žádný leak na interní IP.
 *     Pokud server vrátí 3xx, považujeme za chybu (volající dostane
 *     `FETCH_REDIRECT` a může nabídnout manuální upload).
 *   - Stream čteme po chunkách s hard-limitem 10 MB → cancel.
 *   - Timeout 8s přes AbortController.
 *
 * Hází `ImageFetchError` se konkrétní chybovou kódem.
 */
export async function downloadAndStoreImage(
  imageUrl: string,
  userId: string,
  kind: UploadKind = "deals",
): Promise<ProcessedImage> {
  const safe = await isUrlSafe(imageUrl);
  if (!safe.ok) {
    throw new ImageFetchError("URL_UNSAFE", safe.reason ?? "URL není bezpečná.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(imageUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; LovciSlevBot/1.0; +https://lovci-slev.cz)",
        // Strict Accept — bez `*/*` fallbacku ani HEIF/HEIC. Některá CDN
        // (heureka.group, Apple servery) servují HEIF podle Accept headeru
        // a sharp HEIF nepodporuje (potřeboval by libheif). Tím že požadujeme
        // jen JPEG/PNG/WebP, server musí odpovědět buď v podporovaném formátu,
        // nebo 406. Žádné `*/*;q=0.8` na konci — to by mu dovolilo HEIF poslat.
        Accept: "image/jpeg,image/png,image/webp",
      },
      signal: controller.signal,
      // Redirecty zakázáné — kdybychom je sledovali, museli bychom znovu
      // validovat každý hop přes isUrlSafe (race + DNS rebinding okno).
      // Místo toho 3xx → fail, a uživateli nabídneme manuální upload.
      redirect: "manual",
    });
  } catch (err) {
    clearTimeout(timeout);
    if ((err as Error).name === "AbortError") {
      throw new ImageFetchError("FETCH_TIMEOUT", "Vypršel časový limit při stahování obrázku.");
    }
    throw new ImageFetchError("FETCH_FAILED", "Obrázek se nepodařilo stáhnout.");
  } finally {
    clearTimeout(timeout);
  }

  // Status check — opaqueredirect je `redirect: "manual"` výsledek pro 3xx.
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new ImageFetchError(
      "FETCH_REDIRECT",
      "Obrázek byl přesměrován — z bezpečnostních důvodů odmítnuto. Nahraj prosím ručně.",
    );
  }
  if (!response.ok) {
    throw new ImageFetchError(
      "FETCH_BAD_STATUS",
      `Vzdálený server vrátil ${response.status}.`,
    );
  }

  // Content-Type pre-check — pokud server vrací HTML/JSON/text, není to obrázek.
  // Typický případ: user paste Google Images preview URL nebo odkaz na článek
  // místo přímého obrázku. Bez tohohle by sharp dekodér selhal s vágním
  // "DECODE_FAILED" — tohle dává konkrétní actionable hlášku.
  //
  // Kontrolu děláme PŘED čtením body kvůli UX (rychlejší fail) i kvůli budget
  // (HTML stránka může mít stovky KB, není proč to tahat).
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (
    contentType.startsWith("text/") ||
    contentType.startsWith("application/json") ||
    contentType.startsWith("application/xml") ||
    contentType.startsWith("application/xhtml")
  ) {
    throw new ImageFetchError(
      "NOT_AN_IMAGE",
      `Tento odkaz vede na webovou stránku, ne přímo na obrázek. V prohlížeči klikni pravým tlačítkem přímo na obrázek → "Kopírovat adresu obrázku" a vlož tu URL.`,
    );
  }

  // Stream s limitem — pokud Content-Length headerem podvádějí, hard limit
  // přes počítání bytes je jediná spolehlivá pojistka.
  const reader = response.body?.getReader();
  if (!reader) {
    throw new ImageFetchError("FETCH_FAILED", "Prázdná odpověď serveru.");
  }
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    received += value.byteLength;
    if (received > MAX_INPUT_BYTES) {
      try {
        await reader.cancel();
      } catch {
        /* noop */
      }
      throw new ImageFetchError(
        "FETCH_TOO_LARGE",
        `Obrázek je příliš velký (max ${MAX_INPUT_BYTES / 1024 / 1024} MB).`,
      );
    }
    chunks.push(value);
  }
  const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));

  // Pipeline pokračuje stejně jako u manuálního uploadu — DRY.
  return processAndStoreImage(buffer, userId, kind);
}

/**
 * Best-effort wrapper kolem `downloadAndStoreImage` — vrací `null` při
 * jakémkoli selhání místo házení. Použito v `/api/fetch-meta`, kde
 * obrázek není kritický (uživatel může nahrát ručně). Loguje detail
 * pro audit, ale do response posílá jen sjednocenou hlášku.
 */
export async function tryDownloadDealImage(
  imageUrl: string,
  userId: string,
): Promise<{ url: string } | { url: null; warning: string }> {
  try {
    const result = await downloadAndStoreImage(imageUrl, userId);
    return { url: result.url };
  } catch (err) {
    if (err instanceof ImageFetchError) {
      console.warn("[image-fetch] auto-download failed:", err.code, "-", err.message, "url:", imageUrl);
      return {
        url: null,
        warning: `Obrázek se nepodařilo automaticky stáhnout (${err.code.toLowerCase().replace(/_/g, " ")}). Nahraj ho prosím ručně.`,
      };
    }
    console.error("[image-fetch] auto-download unexpected:", err);
    return {
      url: null,
      warning: "Obrázek se nepodařilo automaticky stáhnout. Nahraj ho prosím ručně.",
    };
  }
}
