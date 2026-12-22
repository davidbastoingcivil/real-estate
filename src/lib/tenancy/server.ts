import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ACTIVE_ORG_COOKIE, isOperational, type MyOrganization, type PublicOrganization } from "@/lib/tenancy/types";

export type AdminContext = {
  supabase: SupabaseClient;
  user: User;
  organization: MyOrganization;
  organizations: MyOrganization[];
  isPlatformAdmin: boolean;
};

export class TenantAccessError extends Error {
  constructor(message: string, readonly status: 401 | 402 | 403 = 403) { super(message); }
}

type AccountState = { user: User | null; organizations: MyOrganization[]; isPlatformAdmin: boolean; emailBlocked: boolean };

/** Session, memberships and platform role of the current request. */
export async function getAccountState(supabase?: SupabaseClient): Promise<AccountState & { supabase: SupabaseClient }> {
  await connection(); // per-request data: never prerender
  const client = supabase ?? await createSupabaseServerClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return { supabase: client, user: null, organizations: [], isPlatformAdmin: false, emailBlocked: false };
  const [orgs, admin, blocked] = await Promise.all([
    client.rpc("my_organizations"),
    client.rpc("is_platform_admin"),
    client.rpc("is_current_email_blocked"),
  ]);
  return {
    supabase: client,
    user,
    organizations: (orgs.data as MyOrganization[] | null) ?? [],
    isPlatformAdmin: admin.data === true,
    emailBlocked: blocked.data === true,
  };
}

async function pickOrganization(organizations: MyOrganization[]) {
  const preferred = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  return organizations.find(org => org.organization_id === preferred) ?? organizations[0];
}

/**
 * Admin pages: requires a session, an unblocked e-mail and a membership in an operational
 * organization. Redirects to /login, /onboarding/organization or /billing-locked otherwise.
 * Platform admins without an organization of their own are sent to the governance console.
 */
export async function requireAdminPage(): Promise<AdminContext> {
  const state = await getAccountState();
  if (!state.user) redirect("/login?next=/admin");
  if (state.emailBlocked) redirect("/billing-locked?reason=blocked");
  if (!state.organizations.length) redirect(state.isPlatformAdmin ? "/admin/super" : "/onboarding/organization");
  const organization = await pickOrganization(state.organizations);
  if (organization.is_blocked) redirect("/billing-locked?reason=member");
  if (!isOperational(organization.billing_status) || organization.deletion_scheduled_at) redirect("/billing-locked");
  return { supabase: state.supabase, user: state.user, organization, organizations: state.organizations, isPlatformAdmin: state.isPlatformAdmin };
}

/** Same checks as requireAdminPage for server actions and route handlers: throws instead of redirecting. */
export async function requireAdmin(roles: MyOrganization["role"][] = ["owner", "admin", "advisor"]): Promise<AdminContext> {
  const state = await getAccountState();
  if (!state.user) throw new TenantAccessError("Inicia sesión para administrar los inmuebles.", 401);
  if (state.emailBlocked) throw new TenantAccessError("Este correo está bloqueado en la plataforma.");
  if (!state.organizations.length) throw new TenantAccessError("Tu cuenta aún no pertenece a una organización.");
  const organization = await pickOrganization(state.organizations);
  if (organization.is_blocked) throw new TenantAccessError("Tu acceso a esta organización fue bloqueado.");
  if (!isOperational(organization.billing_status) || organization.deletion_scheduled_at) {
    throw new TenantAccessError("La organización está suspendida. Regulariza el pago para continuar.", 402);
  }
  if (!roles.includes(organization.role)) throw new TenantAccessError("Tu rol no permite esta acción.");
  return { supabase: state.supabase, user: state.user, organization, organizations: state.organizations, isPlatformAdmin: state.isPlatformAdmin };
}

/** Governance console: platform admins only. */
export async function requirePlatformAdmin() {
  const state = await getAccountState();
  if (!state.user) throw new TenantAccessError("Inicia sesión.", 401);
  if (!state.isPlatformAdmin) throw new TenantAccessError("Solo el super administrador de la plataforma puede hacer esto.");
  return { supabase: state.supabase, user: state.user };
}

/** Normalised host of a request (no port, lowercase). */
export function hostFromRequest(request: Request) {
  const forwarded = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  return forwarded.split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
}

/** Tenant served on this host (custom domain, subdomain or the platform default). */
export async function resolvePublicOrganization(supabase: SupabaseClient, host: string): Promise<PublicOrganization | null> {
  const { data, error } = await supabase.rpc("resolve_public_organization", { p_host: host });
  if (error) throw new Error(`No se pudo identificar la inmobiliaria: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return row ? row as PublicOrganization : null;
}
