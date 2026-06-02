import sanitize from "sanitize-html";

/** Povolené prefixy pro `<img src>` v rich-textu — pouze lokální cesty
 *  do našeho upload adresáře. Externí URL jsou zakázány proto, aby:
 *    1) upstream nemohl po čase vrátit 404 → `next/image` šum v logu,
 *    2) cizí server neměl reflektor (tracking via image load),
 *    3) měli jsme garanci, že každý obrázek prošel naší pipeline
 *       (re-encode přes sharp, EXIF strip, magic-byte check).
 *
 *  Auto-fetch externích `<img>` při paste řeší klient v `rich-editor.tsx`
 *  přes `/api/uploads/content/from-url`. Pokud klient selže (CORS, server
 *  neodpoví), sanitizer `<img>` odstraní — uživatel uvidí komentář bez
 *  obrázku místo permanentně rozbitého odkazu. */
const LOCAL_IMG_PREFIXES = ["/uploads/content/", "/uploads/deals/"] as const;

function isLocalImageSrc(src: string | undefined): boolean {
  if (!src) return false;
  return LOCAL_IMG_PREFIXES.some((p) => src.startsWith(p));
}

/**
 * Sanitizuje HTML z rich editoru — povoluje jen bezpečné tagy a atributy.
 * Používá se na serveru při ukládání deal description / komentářů.
 *
 * **Img src whitelist**: `<img>` musí mít
 * `src` začínající `/uploads/content/` nebo `/uploads/deals/`. Externí
 * URL (http(s)://...) i jiné relativní cesty vedou k odstranění celého
 * `<img>` tagu (přes `exclusiveFilter`). Detaily v `LOCAL_IMG_PREFIXES`
 * komentáři výše.
 *
 * **YouTube embedy**: TipTap Youtube extension
 * v editoru vkládá strukturu `<div data-youtube-video><iframe src="https://
 * www.youtube-nocookie.com/embed/..."></iframe></div>`. Sanitizer:
 *   1) povolí `iframe` jen s `src` na `youtube.com` / `youtube-nocookie.com`
 *      (přes `allowedIframeHostnames` — sanitize-html parsuje URL a kontroluje
 *      hostname, takže `<iframe src="https://attacker.com">` se odstraní),
 *   2) povolí `div` jen s `data-youtube-video` atributem (wrapper pro
 *      responsive aspect-ratio styling — žádné jiné `<div>` v rich textu
 *      nepotřebujeme),
 *   3) `iframe` má whitelist atributů jen pro YouTube standard
 *      (`allow="encrypted-media; picture-in-picture; fullscreen"`,
 *      `allowfullscreen`, `loading="lazy"`, …).
 *
 * CSP `frame-src` v `next.config.js` navíc browser-level whitelistuje jen
 * youtube domény — defense-in-depth, kdyby sanitizer měl bug.
 */
export function sanitizeRichHtml(dirty: string): string {
  return sanitize(dirty, {
    allowedTags: [
      // Formátování
      "p", "br", "strong", "b", "em", "i", "u", "s",
      // Nadpisy
      "h2", "h3",
      // Seznamy
      "ul", "ol", "li",
      // Odkazy
      "a",
      // Obrázky
      "img",
      // YouTube embed wrapper + iframe (whitelist hostname níže)
      "div", "iframe",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "class"],
      // `div` jen jako wrapper pro YouTube embed (TipTap přidává
      // `data-youtube-video` atribut). Bez tohoto atributu by user mohl
      // napsat libovolný `<div class="…">` a obejít prose styling — proto
      // jen tento jeden konkrétní use case.
      div: ["data-youtube-video"],
      // YouTube iframe atributy — striktně whitelist. `srcdoc`, `name`,
      // `sandbox` apod. záměrně chybí (riziko XSS / clickjacking).
      iframe: [
        "src",
        "width",
        "height",
        "frameborder",
        "allow",
        "allowfullscreen",
        "loading",
        "title",
        "class",
      ],
    },
    allowedSchemes: ["http", "https"],
    allowedSchemesByTag: {
      img: ["http", "https"],
    },
    /** Hostname whitelist pro `<iframe src>` — sanitize-html parsuje URL
     *  a kontroluje, že hostname matchuje. Cokoliv mimo seznam → iframe
     *  se odstraní (i s obsahem). `youtube-nocookie.com` je default
     *  z TipTap Youtube extension (`nocookie: true`). */
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com"],
    transformTags: {
      a: sanitize.simpleTransform("a", {
        rel: "noopener noreferrer nofollow",
        target: "_blank",
      }),
    },
    /** Odstraní celý `<img>` tag, pokud `src` nemíří na lokální `/uploads/...`.
     *  Defense in depth proti externím obrázkům, které by se po čase staly
     *  rozbitými (404 / domain expired). Klient by měl tyto externí URL
     *  auto-fetchnout přes `/api/uploads/content/from-url` před odesláním,
     *  ale sanitizer je poslední pojistka. */
    exclusiveFilter: (frame) => {
      if (frame.tag === "img") {
        return !isLocalImageSrc(frame.attribs?.src);
      }
      return false;
    },
  });
}

/**
 * Detekce, zda text vypadá jako HTML (obsahuje tagy) nebo je prostý text.
 * Starý obsah (plain text) nemá HTML tagy — tato funkce to rozliší.
 */
export function isHtmlContent(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text);
}

/**
 * Převede rich-text HTML (z komentářů / popisů) na čistý plain-text excerpt.
 * Pro náhledy, kde NEchceme renderovat plné HTML (obrázky, formátování) —
 * např. „Poslední komentáře" na profilu, notification preview.
 *
 * Strip tagů + dekódování základních entit + kolaps whitespace. Není to
 * bezpečnostní funkce (od toho je `sanitizeRichHtml`), jen UX excerpt —
 * výstup se vykresluje jako text (React escapuje).
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
