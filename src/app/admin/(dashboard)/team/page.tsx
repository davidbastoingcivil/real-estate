import { requireAdminPage } from "@/lib/tenancy/server";
import { billingStatusLabel, type BillingStatus } from "@/lib/tenancy/types";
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

export default async function TeamPage() {
  const { supabase, organization, user } = await requireAdminPage();
  const canManage = organization.role !== "advisor";
  const [{ data: usageRows }, { data: members }, { data: invitations }] = await Promise.all([
    supabase.rpc("organization_usage", { p_organization_id: organization.organization_id }),
    supabase.from("organization_members").select("user_id,email,role,is_blocked,created_at").eq("organization_id", organization.organization_id).order("created_at"),
    canManage
      ? supabase.from("organization_invitations").select("id,email,role,token,expires_at,accepted_at").eq("organization_id", organization.organization_id).is("accepted_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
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
      <p className="plan-note">Para mejorar el plan o pagar la suscripción, escríbenos por WhatsApp. El cobro en línea se habilitará pronto.</p>
    </section>}

    <TeamManager
      canManage={canManage}
      currentUserId={user.id}
      members={(members ?? []) as TeamMember[]}
      invitations={(invitations ?? []) as TeamInvitation[]}
    />
  </section>;
}
