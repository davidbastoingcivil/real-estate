"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, TenantAccessError } from "@/lib/tenancy/server";

export async function deleteLead(id: number): Promise<{ success: true } | { success: false; error: string }> {
  try {
    if (!Number.isSafeInteger(id) || id < 1) throw new Error("Solicitud no válida.");
    const { supabase, organization } = await requireAdmin(["owner", "admin"]);
    const { error, count } = await supabase.from("leads").delete({ count: "exact" }).eq("id", id).eq("organization_id", organization.organization_id);
    if (error) throw error;
    if (!count) throw new Error("No se encontró la solicitud o no tienes permiso para borrarla.");
    revalidatePath("/admin/leads");
    return { success: true };
  } catch (error) {
    if (error instanceof TenantAccessError) return { success: false, error: error.message };
    return { success: false, error: error instanceof Error ? error.message : "No se pudo borrar la solicitud." };
  }
}
