import { describe, it, expect } from "vitest";
import { normalizeText, normalizeWord } from "@/lib/moderation/normalize";
import { htmlToText } from "@/lib/sanitize-html";

describe("normalizeText", () => {
  it("collapse opakovaných znaků (fuuuck → fuck)", () => {
    expect(normalizeText("fuuuck").strict).toBe("fuck");
  });
  it("strip diakritiky přes NFKD", () => {
    expect(normalizeWord("hříšník")).toBe("hrisnik");
  });
  it("leetspeak normalizace ($h1t → shit)", () => {
    expect(normalizeText("$h1t").strict).toBe("shit");
  });
  it("homoglyph: cyrilice → latinka", () => {
    // první znak je cyrilické 'а' (U+0430), ne latinské 'a'
    expect(normalizeText("аhoj").strict).toBe("ahoj");
  });
  it("lenient zachovává hranice slov, strict je spojí", () => {
    const n = normalizeText("bad word");
    expect(n.lenient).toBe("bad word");
    expect(n.strict).toBe("badword");
  });
});

describe("moderace na plain-textu (fix HTML bypassu)", () => {
  it("inline tagy neobejdou slovníkový match", () => {
    // Surové HTML by se normalizovalo na 'fstrongustrongck' a prošlo.
    // Po htmlToText → 'f u ck' → strict normalizace → 'fuck'.
    const plain = htmlToText("f<strong>u</strong>ck");
    expect(normalizeText(plain).strict).toBe("fuck");
  });
});
