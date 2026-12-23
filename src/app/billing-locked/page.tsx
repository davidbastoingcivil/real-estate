import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { headers } from "next/headers";
import { buildReference, checkoutConfig, checkoutUrl } from "@/lib/billing/wompi";
import { planTotalCop } from "@/lib/billing/pricing";
import { getAccountState } from "@/lib/tenancy/server";
import { billingStatusLabel } from "@/lib/tenancy/types";
import SignOutButton from "./SignOutButton";

export const metadata = { title: "Acceso suspendido" };

export default async function BillingLockedPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const state = await getAccountState();
  const org = state.organizations[0];
  // Suspended for non-payment: the owner or an admin can pay here and get access back right away.
  const canPay = !reason && org && !org.deletion_scheduled_at && org.role !== "advisor"
    && org.suspended_reason === "Pago vencido por más de 7 días";
  const checkout = canPay ? checkoutConfig() : null;
  let payUrl: string | null = null;
  let payLabel = "";
  if (checkout && org) {
    const planCode = org.plan_code === "trial" ? "starter" : org.plan_code;
    const { data: plan } = await state.supabase.from("plans").select("code,name,price_cop,vat_rate").eq("code", planCode).maybeSingle();
    if (plan && plan.price_cop > 0) {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
      const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
      payUrl = checkoutUrl(checkout, { reference: buildReference(org.organization_id, plan.code), amountCop: planTotalCop(plan.price_cop, Number(plan.vat_rate)), redirectUrl: `${proto}://${host}/admin/team?pago=wompi`, customerEmail: state.user?.email ?? undefined });
      payLabel = `Pagar plan ${plan.name} ($ ${planTotalCop(plan.price_cop, Number(plan.vat_rate)).toLocaleString("es-CO")} IVA incluido) y reactivar`;
    }
  }
  const title = reason === "blocked" ? "Este correo está bloqueado"
    : reason === "member" ? "Tu acceso fue bloqueado"
    : org?.deletion_scheduled_at ? "La inmobiliaria está programada para eliminación"
    : "La cuenta de la inmobiliaria está suspendida";
  const detail = reason === "blocked" ? "El administrador de la plataforma bloqueó este correo. Si crees que es un error, escríbenos para revisarlo."
    : reason === "member" ? "El dueño de la inmobiliaria bloqueó tu usuario. Pídele que te habilite de nuevo."
    : org?.deletion_scheduled_at ? `Los datos se eliminarán de forma definitiva el ${new Date(org.deletion_scheduled_at).toLocaleDateString("es-CO", { dateStyle: "long" })}. Contáctanos antes de esa fecha si quieres recuperarla o exportar tu información.`
    : org ? `Estado: ${billingStatusLabel[org.billing_status]}.${org.suspended_reason ? ` Motivo: ${org.suspended_reason}.` : ""} El sitio público, el panel y los informes PDF están pausados hasta regularizar la cuenta.`
    : "No encontramos una inmobiliaria activa para tu cuenta.";
  return <main className="admin-login-page auth-page">
    <section className="admin-login-card auth-card">
      <div className="admin-lock is-warning"><LockKeyhole size={20}/></div>
      <span className="eyebrow">ACCESO PAUSADO</span>
      <h1>{title}</h1>
      <p>{detail}</p>
      <div className="auth-actions">
        {payUrl && <a className="button button-dark" href={payUrl}>{payLabel}</a>}
        {state.user && <SignOutButton/>}
        {!state.user && <Link className="button button-dark" href="/login">Ir al acceso</Link>}
      </div>
    </section>
  </main>;
}
