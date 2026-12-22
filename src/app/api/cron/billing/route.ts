import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily job (vercel.json → crons). Expired trials or periods become past_due; past_due for
 * more than 7 days becomes suspended. Vercel sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const supabase = createServiceRoleClient();
  if (!supabase) return NextResponse.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  const { data, error } = await supabase.rpc("billing_daily_maintenance");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  console.info("[billing] daily maintenance", JSON.stringify(data));
  return NextResponse.json({ ok: true, result: data });
}
