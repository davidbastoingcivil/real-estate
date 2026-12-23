import { describe, expect, it } from "vitest";
import { formatLegalId, nitCheckDigit } from "@/lib/legal";
import { planTotalCop } from "@/lib/billing/pricing";

describe("NIT check digit (DIAN)", () => {
  it("matches published NITs", () => {
    expect(nitCheckDigit("890903938")).toBe(8); // Bancolombia
    expect(nitCheckDigit("800197268")).toBe(4); // DIAN
  });
  it("rejects non-numeric input", () => expect(nitCheckDigit("")).toBeNull());
});

describe("plan prices with VAT", () => {
  it("adds 19 % like public.plan_total_cop", () => {
    expect(planTotalCop(149_000, 0.19)).toBe(177_310);
    expect(planTotalCop(349_000, 0.19)).toBe(415_310);
    expect(planTotalCop(149_000, 0)).toBe(149_000);
  });
});

describe("legal identity", () => {
  it("formats the document label", () => {
    expect(formatLegalId({ legalIdType: "CC", legalId: "123456" })).toBe("C.C. 123456");
    expect(formatLegalId({ legalIdType: "NIT", legalId: "900123456-8" })).toBe("NIT 900123456-8");
    expect(formatLegalId({})).toBe("");
  });
});
