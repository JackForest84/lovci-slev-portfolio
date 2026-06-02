import { describe, it, expect } from "vitest";
import { titleForXp, nextTitle, TITLES } from "@/lib/gamification/constants";

describe("titleForXp", () => {
  it("vrací správný titul na hranicích prahů", () => {
    expect(titleForXp(0).key).toBe("stopar");
    expect(titleForXp(24).key).toBe("stopar"); // těsně pod
    expect(titleForXp(25).key).toBe("slidil"); // přesně na prahu
    expect(titleForXp(99).key).toBe("slidil");
    expect(titleForXp(100).key).toBe("lovec");
  });
  it("nejvyšší titul pro velmi vysoké XP", () => {
    expect(titleForXp(10_000_000).key).toBe(TITLES[TITLES.length - 1].key);
  });
  it("nezáporně i pro záporné XP (fallback stopar)", () => {
    expect(titleForXp(-5).key).toBe("stopar");
  });
});

describe("nextTitle", () => {
  it("vrací další titul podle XP", () => {
    expect(nextTitle(0)?.key).toBe("slidil");
    expect(nextTitle(24)?.key).toBe("slidil");
    expect(nextTitle(25)?.key).toBe("lovec");
  });
  it("vrací null na maximálním titulu", () => {
    expect(nextTitle(10_000_000)).toBeNull();
  });
});
