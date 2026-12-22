import { NextResponse } from "next/server";
import { organizationFromReference, verifyWompiSignature, type WompiEvent } from "@/lib/billing/wompi";
import { createServiceRoleClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Wompi events URL. Configure it in the Wompi dashboard as https://<domain>/api/billing/wompi.
 * APPROVED renews the organization for one month; DECLINED/ERROR/VOIDED marks it past_due.
 * Idempotent: billing_events has a unique (provider, external_id).
 */
export async function POST(request: Request) {
  const secret = process.env.WOMPI_EVENTS_SECRET;
  const supabase = createServiceRoleClient();
  if (!secret || !supabase) return NextResponse.json({ error: "Cobro en línea no configurado." }, { status: 503 });

  let event: WompiEvent;
  try { event = await request.json() as WompiEvent; }
  catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
  if (!verifyWompiSignature(event, secret)) return NextResponse.json({ error: "Firma inválida." }, { status: 401 });
  // Reject replays older than one day.
  if (Math.abs(Date.now() / 1000 - event.timestamp) > 86_400) return NextResponse.json({ error: "Evento vencido." }, { status: 400 });

  const transaction = event.data.transaction;
  if (event.event !== "transaction.updated" || !transaction?.id) return NextResponse.json({ ok: true, ignored: event.event });
  if (transaction.currency && transaction.currency !== "COP") return NextResponse.json({ ok: true, ignored: "currency" });

  const { data, error } = await supabase.rpc("billing_apply_event", {
    p_provider: "wompi",
    // A transaction emits several events (PENDING → APPROVED): dedupe per id and status.
    p_external_id: `${transaction.id}:${transaction.status}`,
    p_organization_id: organizationFromReference(transaction.reference),
    p_event_type: event.event,
    p_status: transaction.status,
    p_amount_cop: Math.round(Number(transaction.amount_in_cents || 0) / 100),
    p_payload: event as unknown as Record<string, unknown>,
  });
  if (error) {
    console.error("[billing] wompi", error.message);
    return NextResponse.json({ error: "No se pudo registrar el pago." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, result: data });
}
