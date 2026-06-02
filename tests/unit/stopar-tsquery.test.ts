import { describe, it, expect } from "vitest";
import { buildTsQueryText } from "@/lib/stopar/build-tsquery";

describe("buildTsQueryText", () => {
  it("ALL_WORDS spojuje přes &", () => {
    expect(buildTsQueryText("LEGO Technic", "ALL_WORDS")).toBe("'lego' & 'technic'");
  });
  it("ANY_WORD spojuje přes |", () => {
    expect(buildTsQueryText("lego technic", "ANY_WORD")).toBe("'lego' | 'technic'");
  });
  it("EXACT_PHRASE spojuje přes <->", () => {
    expect(buildTsQueryText("lego technic", "EXACT_PHRASE")).toBe("'lego' <-> 'technic'");
  });
  it("strip diakritiky", () => {
    expect(buildTsQueryText("příšerně levné", "ALL_WORDS")).toBe("'priserne' & 'levne'");
  });
  it("tsquery operátory ze vstupu se nedostanou ven (injection guard)", () => {
    const out = buildTsQueryText("a:b (c) !d", "ALL_WORDS") ?? "";
    expect(out).not.toContain(":");
    expect(out).not.toContain("(");
    expect(out).not.toContain(")");
    expect(out).not.toContain("!");
    expect(out).toBe("'a' & 'b' & 'c' & 'd'");
  });
  it("prázdný/jen-symbolový vstup → null", () => {
    expect(buildTsQueryText("", "ALL_WORDS")).toBeNull();
    expect(buildTsQueryText("   ", "ALL_WORDS")).toBeNull();
    expect(buildTsQueryText("!@#%", "ALL_WORDS")).toBeNull();
    expect(buildTsQueryText(null, "ALL_WORDS")).toBeNull();
  });
});
