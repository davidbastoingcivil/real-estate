import { createHash, timingSafeEqual } from "node:crypto";

/** Event body sent by Wompi to the events URL (https://docs.wompi.co/docs/colombia/eventos). */
export type WompiEvent = {
  event: string;
  data: { transaction?: { id: string; status: string; amount_in_cents: number; reference: string; currency?: string } } & Record<string, unknown>;
  signature: { properties: string[]; checksum: string };
  timestamp: number;
  environment?: string;
};

function readPath(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined, source);
}

/**
 * Wompi checksum: SHA-256 of the values named in signature.properties (read from `data`),
 * concatenated in order, followed by the timestamp and the events secret.
 */
export function verifyWompiSignature(event: WompiEvent, secret: string) {
  if (!event?.signature?.checksum || !Array.isArray(event.signature.properties) || !Number.isFinite(event.timestamp)) return false;
  const values = event.signature.properties.map(property => String(readPath(event.data, property) ?? ""));
  const expected = createHash("sha256").update(`${values.join("")}${event.timestamp}${secret}`).digest("hex");
  const received = event.signature.checksum.toLowerCase();
  return expected.length === received.length && timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

const REFERENCE = /^ORG-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-(.*))?$/i;

/**
 * Payment references are `ORG-<organization uuid>-<plan code>-<nonce>`, so the webhook knows who
 * paid and for which plan without trusting other fields. Older or manual references may carry only
 * the uuid (plus any suffix); then the plan is null and the current plan gets renewed.
 */
export function parseReference(reference: string | undefined): { organizationId: string; planCode: string | null } | null {
  const match = REFERENCE.exec(reference ?? "");
  if (!match) return null;
  const first = match[2]?.split("-")[0] ?? "";
  return { organizationId: match[1].toLowerCase(), planCode: /^[a-z][a-z0-9_]{1,30}$/i.test(first) ? first.toLowerCase() : null };
}

export function organizationFromReference(reference: string | undefined) {
  return parseReference(reference)?.organizationId ?? null;
}

export function buildReference(organizationId: string, planCode: string, nonce = Date.now().toString(36)) {
  return `ORG-${organizationId}-${planCode}-${nonce}`;
}

/** Integrity signature for the Web Checkout: SHA-256 of reference + amount in cents + currency + integrity secret. */
export function integritySignature(reference: string, amountInCents: number, currency: string, integritySecret: string) {
  return createHash("sha256").update(`${reference}${amountInCents}${currency}${integritySecret}`).digest("hex");
}

export type CheckoutConfig = { publicKey: string; integritySecret: string };

export function checkoutConfig(): CheckoutConfig | null {
  const publicKey = process.env.WOMPI_PUBLIC_KEY?.trim();
  const integritySecret = process.env.WOMPI_INTEGRITY_SECRET?.trim();
  return publicKey && integritySecret ? { publicKey, integritySecret } : null;
}

export const isSandboxKey = (publicKey: string) => publicKey.startsWith("pub_test_");

/** Wompi Web Checkout URL (https://docs.wompi.co/docs/colombia/widget-checkout-web/). */
export function checkoutUrl(config: CheckoutConfig, input: { reference: string; amountCop: number; redirectUrl: string; customerEmail?: string }) {
  const amountInCents = Math.round(input.amountCop * 100);
  const params = new URLSearchParams({
    "public-key": config.publicKey,
    currency: "COP",
    "amount-in-cents": String(amountInCents),
    reference: input.reference,
    "signature:integrity": integritySignature(input.reference, amountInCents, "COP", config.integritySecret),
    "redirect-url": input.redirectUrl,
  });
  if (input.customerEmail) params.set("customer-data:email", input.customerEmail);
  return `https://checkout.wompi.co/p/?${params.toString()}`;
}
