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

/**
 * Payment references are created as `ORG-<organization uuid>-<anything>` (payment link or
 * widget), so the webhook knows which organization paid without trusting other fields.
 */
export function organizationFromReference(reference: string | undefined) {
  const match = /^ORG-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-|$)/i.exec(reference ?? "");
  return match ? match[1].toLowerCase() : null;
}
