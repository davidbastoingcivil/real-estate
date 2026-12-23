import Link from "next/link";
import { headers } from "next/headers";
import { buildReference, checkoutConfig, checkoutUrl, isSandboxKey } from "@/lib/billing/wompi";
import { requireAdminPage } from "@/lib/tenancy/server";
import { billingStatusLabel, type BillingStatus } from "@/lib/tenancy/types";
import { planTotalCop, vatPercent } from "@/lib/billing/pricing";
import BillingDetailsForm from "./BillingDetailsForm";
import TeamManager, { type TeamInvitation, type TeamMember } from "./TeamManager";

export const metadata = { title: "Equipo y plan" };

type Usage = {
  plan_name: string; max_properties: number; properties_used: number; max_members: number; members_used: number;
  monthly_reports: number; reports_used: number; monthly_official_syncs: number; official_syncs_used: number;
  billing_status: BillingStatus; trial_ends_at: string | null; current_period_end: string | null;
};

function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  const ratio = max > 0 ? Math.min(1, used / max) : 1;
  return <div className="plan-meter">
    <div><span>{label}</span><b>{used.toLocaleString("es-CO")} / {max.toLocaleString("es-CO")}</b></div>
    <progress value={ratio} max={1} aria-label={label} data-level={ratio >= 0.9 ? "high" : ratio >= 0.7 ? "medium" : "low"}/>
  </div>;
}

const date = (value: string | null) => value ? new Date(value).toLocaleDateString("es-CO", { dateStyle: "long", timeZone: "America/Bogota" }) : null;

type Plan = { code: string; name: string; price_cop: number; vat_rate: number; max_properties: number; max_members: number; monthly_reports: number; monthly_official_syncs: number };

const cop = (value: number) => `$ ${value.toLocaleString("es-CO")}`;

async function redirectUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/admin/team?pago=wompi`;
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ pago?: string; id?: string }> }) {
  const { pago } = await searchParams;
  const { supabase, organization, user } = await requireAdminPage();
  const canManage = organization.role !== "advisor";
  const [{ data: usageRows }, { data: members }, { data: invitations }, { data: planRows }, { data: billingRow }] = await Promise.all([
    supabase.rpc("organization_usage", { p_organization_id: organization.organization_id }),
    supabase.from("organization_members").select("user_id,email,role,is_blocked,created_at").eq("organization_id", organization.organization_id).order("created_at"),
    canManage
      ? supabase.from("organization_invitations").select("id,email,role,token,expires_at,accepted_at").eq("organization_id", organization.organization_id).is("accepted_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("plans").select("code,name,price_cop,vat_rate,max_properties,max_members,monthly_reports,monthly_official_syncs").gt("price_cop", 0).order("sort_order"),
    supabase.from("organizations").select("billing_legal_name,billing_tax_id_type,billing_tax_id,billing_email,billing_address,billing_city").eq("id", organization.organization_id).maybeSingle(),
  ]);
  const billing = {
    legalName: billingRow?.billing_legal_name ?? "", taxIdType: billingRow?.billing_tax_id_type ?? "NIT", taxId: billingRow?.billing_tax_id ?? "",
    email: billingRow?.billing_email ?? user.email ?? "", address: billingRow?.billing_address ?? "", city: billingRow?.billing_city ?? "",
  };
  const billingComplete = Boolean(billingRow?.billing_legal_name && billingRow.billing_tax_id && billingRow.billing_email && billingRow.billing_address && billingRow.billing_city);
  const checkout = canManage ? checkoutConfig() : null;
  const returnUrl = checkout ? await redirectUrl() : "";
  const plans = (planRows ?? []) as Plan[];
  const usage = (Array.isArray(usageRows) ? usageRows[0] : usageRows) as Usage | undefined;

  return <section className="team-page">
    <header className="admin-page-title admin-cms-title">
      <div><div className="eyebrow"><span/> {organization.name.toUpperCase()}</div><h1>Equipo y plan</h1>
        <p>Invita asesores, define quién puede publicar o administrar y revisa el consumo del mes.</p></div>
    </header>

    {usage && <section className="admin-form-card plan-card">
      <div className="plan-card-head">
        <div><small>Plan actual</small><h2>{usage.plan_name}</h2></div>
        <span className={`plan-status plan-status-${usage.billing_status}`}>{billingStatusLabel[usage.billing_status]}</span>
      </div>
      {usage.trial_ends_at && organization.plan_code === "trial" && <p className="plan-note">La prueba termina el {date(usage.trial_ends_at)}.</p>}
      {usage.current_period_end && <p className="plan-note">Periodo pagado hasta el {date(usage.current_period_end)}.</p>}
      <div className="plan-meters">
        <Meter label="Inmuebles" used={Number(usage.properties_used)} max={usage.max_properties}/>
        <Meter label="Usuarios" used={Number(usage.members_used)} max={usage.max_members}/>
        <Meter label="Informes PDF este mes" used={usage.reports_used} max={usage.monthly_reports}/>
        <Meter label="Consultas IGAC/DANE este mes" used={usage.official_syncs_used} max={usage.monthly_official_syncs}/>
      </div>
      {pago === "wompi" && <div className="plan-payment-notice" role="status">Recibimos el resultado de tu pago. Si fue aprobado, el plan se activa en menos de un minuto: recarga esta página para verlo.</div>}
      {canManage && plans.length > 0 && <div className="plan-options">
        <h3>Datos de facturación</h3>
        <BillingDetailsForm initial={billing} complete={billingComplete}/>
        <h3>{organization.plan_code === "trial" ? "Elige tu plan" : "Renueva o cambia de plan"}</h3>
        <div className="plan-options-grid">{plans.map(plan => {
          const current = plan.code === organization.plan_code;
          return <article key={plan.code} className={`plan-option${current ? " current" : ""}`}>
            <div><b>{plan.name}</b><span>{cop(planTotalCop(plan.price_cop, plan.vat_rate))}<small> / mes</small></span><small className="plan-vat">{cop(plan.price_cop)} + IVA {vatPercent(plan.vat_rate)} %</small></div>
            <ul>
              <li>{plan.max_properties.toLocaleString("es-CO")} inmuebles</li>
              <li>{plan.max_members} usuarios</li>
              <li>{plan.monthly_reports.toLocaleString("es-CO")} informes PDF al mes</li>
              <li>{plan.monthly_official_syncs} consultas IGAC/DANE al mes</li>
            </ul>
            {checkout && !billingComplete
              ? <span className="plan-option-pending">Completa los datos de facturación para pagar</span>
              : checkout
              ? <a className="button button-dark" href={checkoutUrl(checkout, { reference: buildReference(organization.organization_id, plan.code), amountCop: planTotalCop(plan.price_cop, plan.vat_rate), redirectUrl: returnUrl, customerEmail: user.email ?? undefined })}>
                  {current && organization.plan_code !== "trial" ? "Pagar un mes más" : `Pagar ${plan.name}`}</a>
              : <span className="plan-option-pending">Pago en línea próximamente</span>}
          </article>;
        })}</div>
        <p className="plan-note">{checkout
          ? <>Pago seguro con Wompi (Bancolombia): tarjeta, PSE, Nequi o Bancolombia. Precios en pesos colombianos, IVA incluido en el total. Cada pago suma un mes; los días que te queden se conservan y recibes factura electrónica en el correo registrado. <Link href="/terminos" target="_blank">Términos del servicio</Link>.{isSandboxKey(checkout.publicKey) && <b> Modo de pruebas: no se cobra dinero real.</b>}</>
          : "Mientras habilitamos el pago en línea, escríbenos por WhatsApp para activar tu plan."}</p>
      </div>}
    </section>}

    <TeamManager
      canManage={canManage}
      currentUserId={user.id}
      members={(members ?? []) as TeamMember[]}
      invitations={(invitations ?? []) as TeamInvitation[]}
    />
  </section>;
}
