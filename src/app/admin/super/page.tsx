import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getAccountState } from "@/lib/tenancy/server";
import type { BillingStatus } from "@/lib/tenancy/types";
import PendingInvoices, { type InvoiceRow } from "./PendingInvoices";
import GovernanceTable, { type GovernanceOrganization } from "./GovernanceTable";

export const metadata = { title: "Gobernanza de la plataforma" };

export default async function SuperAdminPage() {
  const state = await getAccountState();
  if (!state.user) redirect("/login?next=/admin/super");
  if (!state.isPlatformAdmin) redirect("/admin");
  const [{ data: organizations, error }, { data: blocked }, { data: audit }, { data: invoices }] = await Promise.all([
    state.supabase.rpc("admin_list_organizations"),
    state.supabase.from("blocked_emails").select("email,reason,created_at").order("created_at", { ascending: false }),
    state.supabase.from("audit_logs").select("id,action,organization_slug,actor_email,created_at,details").order("created_at", { ascending: false }).limit(30),
    state.supabase.from("billing_events").select("id,created_at,amount_cop,subtotal_cop,vat_cop,invoice_status,invoice_number,external_id,buyer").neq("invoice_status", "not_required").order("invoice_status", { ascending: false }).order("created_at", { ascending: false }).limit(50),
  ]);
  const rows = (organizations ?? []) as GovernanceOrganization[];
  const counts = rows.reduce((total, org) => ({ ...total, [org.billing_status]: (total[org.billing_status] ?? 0) + 1 }), {} as Partial<Record<BillingStatus, number>>);

  return <main className="admin-workspace admin-cms super-console">
    <div className="admin-cms-main super-main">
      <header className="admin-page-title admin-cms-title">
        <div><div className="eyebrow"><span/> PANEL MAESTRO</div><h1><ShieldCheck size={26}/> Gobernanza de organizaciones</h1>
          <p>Suspende, reactiva, bloquea correos o elimina inmobiliarias. Cada acción queda registrada en la auditoría.</p></div>
        <Link className="button button-outline" href="/admin">Ir a mi panel</Link>
      </header>
      {error && <div className="admin-error" role="alert">No se pudo cargar la lista: {error.message}</div>}
      <div className="super-kpis">
        <div><b>{rows.length}</b><span>Organizaciones</span></div>
        <div><b>{counts.active ?? 0}</b><span>Activas</span></div>
        <div><b>{counts.past_due ?? 0}</b><span>Pago pendiente</span></div>
        <div><b>{(counts.suspended ?? 0) + (counts.canceled ?? 0)}</b><span>Suspendidas o canceladas</span></div>
        <div><b>{rows.reduce((sum, org) => sum + org.property_count, 0)}</b><span>Inmuebles en total</span></div>
      </div>
      <GovernanceTable organizations={rows} blockedEmails={(blocked ?? []) as { email: string; reason: string | null; created_at: string }[]}/>
      <PendingInvoices rows={(invoices ?? []) as InvoiceRow[]}/>
      <section className="admin-form-card super-audit">
        <h2>Auditoría reciente</h2>
        {(audit ?? []).length ? <ul>{(audit as { id: number; action: string; organization_slug: string | null; actor_email: string | null; created_at: string }[]).map(entry =>
          <li key={entry.id}><time>{new Date(entry.created_at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</time><b>{entry.action}</b><span>{entry.organization_slug ?? "—"}</span><small>{entry.actor_email ?? "sistema"}</small></li>)}</ul>
          : <p>Sin eventos todavía.</p>}
      </section>
    </div>
  </main>;
}
