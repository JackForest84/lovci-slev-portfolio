import { describe, it, expect } from "vitest";
import { dealCreateSchema } from "@/lib/validators/deal";

// Regresní testy pro `optionalDate` — produkční bug epoch-0 coerce (2026-04-18):
// `expiresAt: 0/false` se přes z.coerce.date() tiše stalo 1.1.1970 a cron deal
// hned označil jako vypršelý.
const baseDeal = {
  title: "Sleva na LEGO Technic 42100",
  url: "https://example.com/deal",
  description: "Dostatečně dlouhý popis této slevy pro validaci.",
};

describe("dealCreateSchema.optionalDate (epoch-0 ochrana)", () => {
  it("expiresAt: 0 → null (ne 1970)", () => {
    const r = dealCreateSchema.safeParse({ ...baseDeal, expiresAt: 0 });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.expiresAt).toBeNull();
  });
  it("expiresAt: false → null", () => {
    const r = dealCreateSchema.safeParse({ ...baseDeal, expiresAt: false });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.expiresAt).toBeNull();
  });
  it('expiresAt: "" → null', () => {
    const r = dealCreateSchema.safeParse({ ...baseDeal, expiresAt: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.expiresAt).toBeNull();
  });
  it("platné budoucí datum projde jako Date", () => {
    const r = dealCreateSchema.safeParse({ ...baseDeal, expiresAt: "2030-06-01" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.expiresAt).toBeInstanceOf(Date);
  });
  it("datum před rokem 2000 je odmítnuto", () => {
    const r = dealCreateSchema.safeParse({ ...baseDeal, expiresAt: "1995-01-01" });
    expect(r.success).toBe(false);
  });
});
