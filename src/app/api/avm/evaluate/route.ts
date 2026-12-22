import { NextResponse } from "next/server";
import { calculatePropertyValuation, savePropertyValuation } from "@/lib/avm/valuationEngine";
import { requireAdmin, TenantAccessError } from "@/lib/tenancy/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { property_id?: string | number; persist?: boolean };
  try {
    body = await request.json() as { property_id?: string | number; persist?: boolean };
  } catch {
    return NextResponse.json({ error: "Envía un cuerpo JSON válido." }, { status: 400 });
  }
  const propertyId = Number(body.property_id);
  if (!Number.isSafeInteger(propertyId) || propertyId < 1) {
    return NextResponse.json({ error: "property_id debe ser un identificador válido." }, { status: 400 });
  }

  try {
    // Comparables are tenant data: valuations are an internal tool of each organization.
    const { supabase, user, organization } = await requireAdmin();
    const valuation = await calculatePropertyValuation(supabase, propertyId, organization.organization_id);
    const valuationId = body.persist === true ? await savePropertyValuation(supabase, valuation, user.id) : null;
    return NextResponse.json({ ...valuation, valuation_id: valuationId, is_admin: true }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "No se pudo calcular la estimación.";
    return NextResponse.json({ error: message }, { status: message.includes("No se encontró") ? 404 : 503 });
  }
}
