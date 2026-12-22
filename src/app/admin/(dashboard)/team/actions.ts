"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, TenantAccessError } from "@/lib/tenancy/server";

type Result = { success: true; inviteUrl?: string } | { success: false; error: string };

function message(error: unknown, fallback: string) {
  if (error instanceof TenantAccessError) return error.message;
  const text = error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "";
  if (/member_limit/.test(text)) return "Tu plan alcanzó el máximo de usuarios. Mejora el plan o retira a alguien del equipo.";
  if (/invalid_email/.test(text)) return "Escribe un correo válido.";
  if (/email_blocked/.test(text)) return "Ese correo está bloqueado en la plataforma.";
  if (/owner_locked/.test(text)) return "El propietario de la organización no se puede modificar.";
  if (/self_change/.test(text)) return "No puedes cambiar tu propio acceso.";
  if (/forbidden|42501/.test(text)) return "Solo el propietario o un administrador pueden gestionar el equipo.";
  return text || fallback;
}

/** Creates a 7-day invitation link. The owner shares it (WhatsApp, e-mail); no mail server needed. */
export async function inviteMember(email: string, role: "admin" | "advisor", origin: string): Promise<Result> {
  try {
    const { supabase, organization } = await requireAdmin(["owner", "admin"]);
    const { data, error } = await supabase.rpc("invite_organization_member", { p_organization_id: organization.organization_id, p_email: email.trim().toLowerCase(), p_role: role });
    if (error) throw error;
    revalidatePath("/admin/team");
    const base = /^https?:\/\/[^/]+$/.test(origin) ? origin : "";
    return { success: true, inviteUrl: `${base}/onboarding/organization?invite=${data}` };
  } catch (error) {
    return { success: false, error: message(error, "No se pudo crear la invitación.") };
  }
}

export async function revokeInvitation(id: string): Promise<Result> {
  try {
    const { supabase, organization } = await requireAdmin(["owner", "admin"]);
    const { error } = await supabase.from("organization_invitations").delete().eq("id", id).eq("organization_id", organization.organization_id);
    if (error) throw error;
    revalidatePath("/admin/team");
    return { success: true };
  } catch (error) {
    return { success: false, error: message(error, "No se pudo revocar la invitación.") };
  }
}

export async function updateMember(userId: string, change: { role?: "admin" | "advisor"; blocked?: boolean; remove?: boolean }): Promise<Result> {
  try {
    const { supabase, organization } = await requireAdmin(["owner", "admin"]);
    const { error } = await supabase.rpc("set_organization_member", {
      p_organization_id: organization.organization_id,
      p_user_id: userId,
      p_role: change.role ?? null,
      p_blocked: change.blocked ?? null,
      p_remove: change.remove === true,
    });
    if (error) throw error;
    revalidatePath("/admin/team");
    return { success: true };
  } catch (error) {
    return { success: false, error: message(error, "No se pudo actualizar el miembro.") };
  }
}
