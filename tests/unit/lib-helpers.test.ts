import { describe, it, expect } from "vitest";
import { computeDiscountPercent, formatPrice } from "@/lib/format-price";
import { jsonLdHtml } from "@/lib/json-ld";
import { safeEqual, matchesToken } from "@/lib/internal-auth";

describe("computeDiscountPercent", () => {
  it("spočítá běžnou slevu", () => {
    expect(computeDiscountPercent(1000, 750)).toBe(25);
  });
  it("zaokrouhluje na celé procento", () => {
    expect(computeDiscountPercent(999, 750)).toBe(25); // 24.9... → 25
  });
  it("vrací null, když původní cena není vyšší", () => {
    expect(computeDiscountPercent(500, 500)).toBeNull();
    expect(computeDiscountPercent(500, 600)).toBeNull();
  });
  it("vrací null při chybějící ceně", () => {
    expect(computeDiscountPercent(null, 100)).toBeNull();
    expect(computeDiscountPercent(100, undefined)).toBeNull();
    expect(computeDiscountPercent(undefined, undefined)).toBeNull();
  });
});

describe("formatPrice", () => {
  it("formátuje 0 jako Zdarma a null jako neznámou", () => {
    expect(formatPrice(0)).toBe("Zdarma");
    expect(formatPrice(null)).toBe("Neznámá cena");
    expect(formatPrice(undefined)).toBe("Neznámá cena");
  });
});

describe("jsonLdHtml (XSS fix)", () => {
  it("escapuje </script> breakout, takže HTML parser ho neuvidí", () => {
    const out = jsonLdHtml({ name: "</script><img src=x onerror=alert(1)>" });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out.toLowerCase()).not.toContain("</script>");
  });
  it("zůstává validním JSON se stejnými hodnotami (round-trip)", () => {
    const data = { a: "x<y>z & w", b: 1, c: ["</script>"] };
    expect(JSON.parse(jsonLdHtml(data))).toEqual(data);
  });
});

describe("safeEqual / matchesToken", () => {
  it("safeEqual je true jen pro shodné stringy", () => {
    expect(safeEqual("secret-token", "secret-token")).toBe(true);
    expect(safeEqual("secret-token", "secret-toked")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false); // různá délka nehází výjimku
  });
  it("matchesToken: fail-closed na chybějící vstupy", () => {
    expect(matchesToken(null, "x")).toBe(false);
    expect(matchesToken(undefined, "x")).toBe(false);
    expect(matchesToken("x", "")).toBe(false); // prázdný akceptovaný token nikoho nepustí
    expect(matchesToken("x", undefined, null)).toBe(false);
  });
  it("matchesToken: true při shodě s některým z tokenů", () => {
    expect(matchesToken("x", "x")).toBe(true);
    expect(matchesToken("x", "a", "x")).toBe(true);
    expect(matchesToken("x", "a", "b")).toBe(false);
  });
});
