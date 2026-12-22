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

describe("Wompi checkout", () => {
  it("round-trips organization and plan through the reference", async () => {
    const { buildReference, parseReference } = await import("@/lib/billing/wompi");
    const reference = buildReference(ORG, "starter", "abc123");
    expect(reference).toBe(`ORG-${ORG}-starter-abc123`);
    expect(parseReference(reference)).toEqual({ organizationId: ORG, planCode: "starter" });
    expect(parseReference(`ORG-${ORG}-202612`)).toEqual({ organizationId: ORG, planCode: null });
    expect(parseReference(`ORG-${ORG}`)).toEqual({ organizationId: ORG, planCode: null });
    expect(parseReference("PAGO-123")).toBeNull();
  });

  it("signs the checkout with the documented integrity formula", async () => {
    const { checkoutUrl, integritySignature } = await import("@/lib/billing/wompi");
    // Example from Wompi's docs: reference + amount in cents + currency + integrity secret.
    expect(integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6"))
      .toBe(createHash("sha256").update("sk8-438k4-xmxm392-sn2m2490000COPprod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6").digest("hex"));
    const url = new URL(checkoutUrl({ publicKey: "pub_test_x", integritySecret: "s" }, { reference: "R", amountCop: 149000, redirectUrl: "https://a.co/admin/team" }));
    expect(url.origin + url.pathname).toBe("https://checkout.wompi.co/p/");
    expect(url.searchParams.get("amount-in-cents")).toBe("14900000");
    expect(url.searchParams.get("currency")).toBe("COP");
    expect(url.searchParams.get("signature:integrity")).toBe(integritySignature("R", 14900000, "COP", "s"));
  });
});
