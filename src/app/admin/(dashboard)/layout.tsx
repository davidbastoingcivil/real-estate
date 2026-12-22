import Link from "next/link";
import { Home, Inbox, LayoutDashboard, Plus, ShieldCheck, Users } from "lucide-react";
import { requireAdminPage } from "@/lib/tenancy/server";
import { billingStatusLabel, roleLabel } from "@/lib/tenancy/types";
import OrganizationSwitcher from "@/components/admin/OrganizationSwitcher";
import AdminSignOut from "@/components/admin/AdminSignOut";
import ThemeToggle from "@/components/ThemeToggle";

// Server actions here also run the OSM sync and, for new properties or an explicit
// "Sincronizar", the Croma (IGAC/DANE) lookup (in `after`), which can take ~30 s.
export const maxDuration = 60;

export default async function AdminDashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { organization, organizations, isPlatformAdmin } = await requireAdminPage();
  const canManage = organization.role !== "advisor";

  return <div className="admin-workspace admin-cms">
    <aside className="admin-sidebar admin-cms-sidebar">
      <Link className="admin-logo" href="/"><span>{organization.name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase()}</span><b>{organization.name.toUpperCase()}<br/><small>{roleLabel[organization.role]} · ADMIN</small></b></Link>
      <OrganizationSwitcher current={organization.organization_id} organizations={organizations.map(org => ({ id: org.organization_id, name: org.name }))}/>
      <div className="admin-side-label">PANEL DE CONTROL</div>
      <Link href="/admin" className="admin-cms-nav"><LayoutDashboard size={17}/> Panel principal</Link>
      <Link href="/admin/properties/new" className="admin-cms-nav"><Plus size={17}/> Nuevo inmueble</Link>
      <Link href="/admin/leads" className="admin-cms-nav"><Inbox size={17}/> Solicitudes</Link>
      {canManage && <Link href="/admin/customize" className="admin-cms-nav"><Home size={17}/> Diseño del sitio</Link>}
      {canManage && <Link href="/admin/team" className="admin-cms-nav"><Users size={17}/> Equipo y plan</Link>}
      {isPlatformAdmin && <Link href="/admin/super" className="admin-cms-nav"><ShieldCheck size={17}/> Panel maestro</Link>}
      <AdminSignOut />
    </aside>
    <div className="admin-cms-main">
      {organization.billing_status === "past_due" && <div className="admin-billing-banner" role="alert">Pago pendiente: {organization.suspended_reason ?? "regulariza la suscripción para evitar la suspensión del sitio."}</div>}
      <header className="admin-topbar admin-cms-topbar"><div><span>{organization.name}</span><small>Estado: {billingStatusLabel[organization.billing_status]} · plan {organization.plan_code}</small></div><div className="admin-topbar-actions"><ThemeToggle/><AdminSignOut compact /></div></header>
      <main className="admin-cms-content">{children}</main>
      <nav className="admin-cms-mobile-nav" aria-label="Administración">
        <Link href="/admin"><LayoutDashboard size={18}/><span>Panel</span></Link>
        <Link href="/admin/properties/new"><Plus size={18}/><span>Nuevo</span></Link>
        <Link href="/admin/leads"><Inbox size={18}/><span>Solicitudes</span></Link>
        {canManage ? <Link href="/admin/team"><Users size={18}/><span>Equipo</span></Link> : null}
        <AdminSignOut compact />
      </nav>
    </div>
  </div>;
}
