import { describe, expect, it } from "vitest";
import { propertySanity } from "@/lib/propertySanity";

const base = { type: "Apartamento", area_sqm: 52, bedrooms: 2, bathrooms: 2, garage_spaces: 0, price: 480_000_000, periodicity: "Único" };

describe("propertySanity", () => {
  it("accepts a normal apartment", () => expect(propertySanity(base)).toEqual({ errors: [], warnings: [] }));
  it("blocks 12 bathrooms in 52 m²", () => expect(propertySanity({ ...base, bathrooms: 12 }).errors).toHaveLength(1));
  it("accepts a small studio and a large house", () => {
    expect(propertySanity({ ...base, area_sqm: 25, bedrooms: 0, bathrooms: 1, price: 180_000_000 }).errors).toEqual([]);
    expect(propertySanity({ ...base, type: "Casa", area_sqm: 120, bedrooms: 4, bathrooms: 5, price: 950_000_000 }).errors).toEqual([]);
  });
  it("does not apply room checks to land", () => expect(propertySanity({ ...base, type: "Lote", area_sqm: 30, bedrooms: 5, bathrooms: 5 }).errors).toEqual([]));
  it("warns on a price with a missing zero", () => expect(propertySanity({ ...base, price: 48_000_000 }).warnings[0]).toMatch(/inusual/));
  it("warns on an unusual monthly rent", () => expect(propertySanity({ ...base, periodicity: "Mensual", price: 25_000_000 }).warnings[0]).toMatch(/canon/));
});
