import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { organizationFromReference, verifyWompiSignature, type WompiEvent } from "@/lib/billing/wompi";
import { brandFromSettings } from "@/lib/tenancy/brand";
import { isOperational, isValidSlug, normalizeSlug } from "@/lib/tenancy/types";

const ORG = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";

function signedEvent(secret: string, overrides: Partial<WompiEvent["data"]["transaction"]> = {}): WompiEvent {
  const transaction = { id: "1234-1610641025-49201", status: "APPROVED", amount_in_cents: 14900000, reference: `ORG-${ORG}-202612`, currency: "COP", ...overrides };
  const timestamp = 1766400000;
  const properties = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const checksum = createHash("sha256").update(`${transaction.id}${transaction.status}${transaction.amount_in_cents}${timestamp}${secret}`).digest("hex");
  return { event: "transaction.updated", data: { transaction }, signature: { properties, checksum }, timestamp };
}

describe("Wompi webhook", () => {
  it("accepts a correctly signed event", () => {
    expect(verifyWompiSignature(signedEvent("test_events_secret"), "test_events_secret")).toBe(true);
  });
  it("rejects a wrong secret or a tampered amount", () => {
    expect(verifyWompiSignature(signedEvent("test_events_secret"), "other")).toBe(false);
    const tampered = signedEvent("test_events_secret");
    tampered.data.transaction!.amount_in_cents = 100;
    expect(verifyWompiSignature(tampered, "test_events_secret")).toBe(false);
  });
  it("rejects malformed signatures", () => {
    const event = signedEvent("s");
    expect(verifyWompiSignature({ ...event, signature: { properties: event.signature.properties, checksum: "abc" } }, "s")).toBe(false);
    expect(verifyWompiSignature({ ...event, signature: undefined as never }, "s")).toBe(false);
  });
  it("extracts the organization only from ORG-<uuid> references", () => {
    expect(organizationFromReference(`ORG-${ORG}-202612`)).toBe(ORG);
    expect(organizationFromReference(`ORG-${ORG.toUpperCase()}`)).toBe(ORG);
    expect(organizationFromReference("pedido-42")).toBeNull();
    expect(organizationFromReference(undefined)).toBeNull();
  });
});

describe("tenancy helpers", () => {
  it("normalises slugs", () => {
    expect(normalizeSlug("  Inmobiliaria Los Andes S.A.S ")).toBe("inmobiliaria-los-andes-s-a-s");
    expect(normalizeSlug("Bogotá Ñandú")).toBe("bogota-nandu");
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("andes-propiedades")).toBe(true);
    expect(isValidSlug("-andes")).toBe(false);
  });
  it("keeps access only for active and past_due organizations", () => {
    expect(isOperational("active")).toBe(true);
    expect(isOperational("past_due")).toBe(true);
    expect(isOperational("suspended")).toBe(false);
    expect(isOperational("canceled")).toBe(false);
  });
  it("builds a PDF brand without leaking the default organization", () => {
    const brand = brandFromSettings({ brandName: "Andes Propiedades", whatsappPhone: "+57 300 111 2233" });
    expect(brand.name).toBe("Andes Propiedades");
    expect(brand.mark).toBe("AN");
    expect(brand.advisor).toEqual({ name: "Andes Propiedades", role: "Asesor inmobiliario", whatsapp: "573001112233" });
    expect(brandFromSettings(null).name).toBe("Inmobiliaria");
  });
});
