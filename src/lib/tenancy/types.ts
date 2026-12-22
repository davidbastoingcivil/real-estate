export type BillingStatus = "active" | "past_due" | "suspended" | "canceled";
export type MemberRole = "owner" | "admin" | "advisor";

/** A row of `my_organizations()`: the organizations the signed-in user belongs to. */
export type MyOrganization = {
  organization_id: string;
  name: string;
  slug: string;
  role: MemberRole;
  billing_status: BillingStatus;
  suspended_reason: string | null;
  plan_code: string;
  deletion_scheduled_at: string | null;
  is_blocked: boolean;
  is_default: boolean;
  custom_domain: string | null;
};

/** Result of `resolve_public_organization(host)`: the tenant a public page belongs to. */
export type PublicOrganization = {
  id: string;
  slug: string;
  name: string;
  billing_status: BillingStatus;
};

/** Suspended and canceled organizations lose access; past_due keeps working with a warning. */
export const isOperational = (status: BillingStatus) => status === "active" || status === "past_due";

export const ACTIVE_ORG_COOKIE = "dbre-active-org";

export const billingStatusLabel: Record<BillingStatus, string> = {
  active: "Activa",
  past_due: "Pago pendiente",
  suspended: "Suspendida",
  canceled: "Cancelada",
};

export const roleLabel: Record<MemberRole, string> = { owner: "Dueño", admin: "Administrador", advisor: "Asesor" };

/** Lowercase slug of 3–40 characters: letters, digits and single hyphens. */
export function normalizeSlug(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

export const isValidSlug = (slug: string) => /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug) && !slug.includes("--");
