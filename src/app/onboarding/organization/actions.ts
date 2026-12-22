"use server";

import { cookies } from "next/headers";
import { getAccountState } from "@/lib/tenancy/server";
import { ACTIVE_ORG_COOKIE, isValidSlug, normalizeSlug } from "@/lib/tenancy/types";

export type OrganizationDraft = {
  name: string;
  slug: string;
  whatsapp: string;
  customDomain: string;
  primaryColor: string;
  accentColor: string;
};

type Result = { success: true; organizationId: string } | { success: false; error: string };

const HEX = /^#[0-9a-f]{6}$/i;

function dbMessage(message: string) {
  if (/slug_taken|duplicate key.*slug/i.test(message)) return "Esa dirección ya está en uso. Elige otra.";
  if (/domain_taken|duplicate key.*custom_domain/i.test(message)) return "Ese dominio ya está registrado por otra inmobiliaria.";
  if (/quota_exceeded/i.test(message)) return "Tu cuenta ya tiene el número máximo de inmobiliarias permitido.";
  if (/email_blocked/i.test(message)) return "Este correo está bloqueado en la plataforma.";
  if (/reserved_slug/i.test(message)) return "Esa dirección está reservada. Elige otra.";
  return "No se pudo crear la inmobiliaria. Revisa los datos e inténtalo de nuevo.";
}

export async function createOrganization(draft: OrganizationDraft): Promise<Result> {
  const { supabase, user, emailBlocked } = await getAccountState();
  if (!user) return { success: false, error: "Tu sesión expiró. Vuelve a ingresar." };
  if (emailBlocked) return { success: false, error: "Este correo está bloqueado en la plataforma." };

  const name = draft.name.trim().replace(/\s+/g, " ");
  const slug = normalizeSlug(draft.slug || draft.name);
  const whatsapp = draft.whatsapp.replace(/\D/g, "");
  const domain = draft.customDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (name.length < 3 || name.length > 80) return { success: false, error: "El nombre debe tener entre 3 y 80 caracteres." };
  if (!isValidSlug(slug)) return { success: false, error: "La dirección debe tener de 3 a 40 letras, números o guiones." };
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 15)) return { success: false, error: "Escribe el WhatsApp con indicativo, por ejemplo 573001234567." };
  if (domain && !/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) return { success: false, error: "El dominio no es válido (ejemplo: inmobiliaria.com.co)." };
  if (!HEX.test(draft.primaryColor) || !HEX.test(draft.accentColor)) return { success: false, error: "Elige colores válidos." };

  const { data, error } = await supabase.rpc("create_organization", {
    p_name: name,
    p_slug: slug,
    p_whatsapp: whatsapp || null,
    p_custom_domain: domain || null,
    p_theme: { primary: draft.primaryColor, accent: draft.accentColor },
  });
  if (error || !data) return { success: false, error: dbMessage(error?.message || "") };
  (await cookies()).set(ACTIVE_ORG_COOKIE, String(data), { path: "/", sameSite: "lax", httpOnly: true, secure: true, maxAge: 60 * 60 * 24 * 365 });
  return { success: true, organizationId: String(data) };
}

export async function setOrganizationLogo(organizationId: string, logoUrl: string): Promise<{ success: boolean; error?: string }> {
  const { supabase, user } = await getAccountState();
  if (!user) return { success: false, error: "Tu sesión expiró." };
  if (!/^https:\/\/[^\s]+$/.test(logoUrl)) return { success: false, error: "La URL del logo no es válida." };
  const { error } = await supabase.rpc("update_organization_branding", { p_organization_id: organizationId, p_branding: { logo_url: logoUrl } });
  return error ? { success: false, error: "No se pudo guardar el logo." } : { success: true };
}

export async function acceptInvitation(token: string): Promise<Result> {
  const { supabase, user } = await getAccountState();
  if (!user) return { success: false, error: "Ingresa con el correo que recibió la invitación." };
  const { data, error } = await supabase.rpc("accept_organization_invitation", { p_token: token });
  if (error || !data) {
    const message = /invitation_email_mismatch/.test(error?.message || "") ? "La invitación fue enviada a otro correo."
      : /invitation_invalid/.test(error?.message || "") ? "La invitación no existe, venció o ya fue usada."
      : /member_limit/.test(error?.message || "") ? "La inmobiliaria alcanzó el máximo de usuarios de su plan."
      : "No se pudo aceptar la invitación.";
    return { success: false, error: message };
  }
  (await cookies()).set(ACTIVE_ORG_COOKIE, String(data), { path: "/", sameSite: "lax", httpOnly: true, secure: true, maxAge: 60 * 60 * 24 * 365 });
  return { success: true, organizationId: String(data) };
}

export async function switchOrganization(organizationId: string) {
  const { organizations } = await getAccountState();
  if (!organizations.some(org => org.organization_id === organizationId)) return;
  (await cookies()).set(ACTIVE_ORG_COOKIE, organizationId, { path: "/", sameSite: "lax", httpOnly: true, secure: true, maxAge: 60 * 60 * 24 * 365 });
}
