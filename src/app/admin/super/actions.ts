"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin, TenantAccessError } from "@/lib/tenancy/server";
import type { BillingStatus } from "@/lib/tenancy/types";

type Result = { success: true; message: string } | { success: false; error: string };

async function guard<T>(task: (client: Awaited<ReturnType<typeof requirePlatformAdmin>>["supabase"]) => Promise<T>): Promise<T | Result> {
  try {
    const { supabase } = await requirePlatformAdmin();
    return await task(supabase);
  } catch (error) {
    return { success: false, error: error instanceof TenantAccessError ? error.message : error instanceof Error ? error.message : "Acción no completada." };
  }
}

export async function setOrganizationStatus(organizationId: string, status: BillingStatus, reason: string, blockOwnerEmail: boolean): Promise<Result> {
  return guard(async supabase => {
    const { error } = await supabase.rpc("admin_set_organization_status", {
      p_organization_id: organizationId, p_status: status, p_reason: reason.trim() || null, p_block_owner_email: blockOwnerEmail,
    });
    if (error) return { success: false, error: error.message } as Result;
    revalidatePath("/admin/super");
    return { success: true, message: status === "active" ? "Organización reactivada." : "Estado actualizado: el acceso quedó cortado de inmediato." } as Result;
  }) as Promise<Result>;
}

export async function setEmailBlocked(email: string, blocked: boolean, reason: string): Promise<Result> {
  return guard(async supabase => {
    const { error } = await supabase.rpc(blocked ? "admin_block_email" : "admin_unblock_email", blocked ? { p_email: email, p_reason: reason.trim() || null } : { p_email: email });
    if (error) return { success: false, error: error.message } as Result;
    revalidatePath("/admin/super");
    return { success: true, message: blocked ? `${email} quedó bloqueado.` : `${email} fue desbloqueado.` } as Result;
  }) as Promise<Result>;
}

export async function scheduleDeletion(organizationId: string, confirmSlug: string): Promise<Result> {
  return guard(async supabase => {
    const { error } = await supabase.rpc("admin_schedule_organization_deletion", { p_organization_id: organizationId, p_confirm_slug: confirmSlug });
    if (error) return { success: false, error: /slug_mismatch/.test(error.message) ? "El slug escrito no coincide." : error.message } as Result;
    revalidatePath("/admin/super");
    return { success: true, message: "Eliminación programada en 30 días. El acceso quedó cortado desde ya." } as Result;
  }) as Promise<Result>;
}

export async function cancelDeletion(organizationId: string): Promise<Result> {
  return guard(async supabase => {
    const { error } = await supabase.rpc("admin_cancel_organization_deletion", { p_organization_id: organizationId });
    if (error) return { success: false, error: error.message } as Result;
    revalidatePath("/admin/super");
    return { success: true, message: "Eliminación cancelada. La organización quedó suspendida: reactívala cuando corresponda." } as Result;
  }) as Promise<Result>;
}

/** Deletes rows (one transaction in the database) and then the organization's files in Storage. */
export async function deleteOrganizationNow(organizationId: string, confirmSlug: string): Promise<Result> {
  return guard(async supabase => {
    const { data, error } = await supabase.rpc("admin_delete_organization_cascade", { p_organization_id: organizationId, p_confirm_slug: confirmSlug });
    if (error) return { success: false, error: /slug_mismatch/.test(error.message) ? "El slug escrito no coincide." : error.message } as Result;
    const paths = ((data as string[] | null) ?? []).filter(Boolean);
    let removed = 0;
    for (let index = 0; index < paths.length; index += 100) {
      const { data: gone, error: storageError } = await supabase.storage.from("property-images").remove(paths.slice(index, index + 100));
      if (storageError) {
        revalidatePath("/admin/super");
        return { success: false, error: `Los datos se eliminaron, pero quedaron archivos sin borrar (${paths.length - removed}). Repite la acción desde «Archivos huérfanos». Detalle: ${storageError.message}` } as Result;
      }
      removed += gone?.length ?? 0;
    }
    revalidatePath("/admin/super");
    return { success: true, message: `Organización eliminada con todos sus datos. Archivos borrados: ${removed}.` } as Result;
  }) as Promise<Result>;
}

/** Purges organizations whose 30-day grace period ended. */
export async function purgeExpiredOrganizations(): Promise<Result> {
  return guard(async supabase => {
    const { data, error } = await supabase.rpc("admin_list_organizations");
    if (error) return { success: false, error: error.message } as Result;
    const due = ((data ?? []) as { organization_id: string; slug: string; deletion_scheduled_at: string | null }[])
      .filter(org => org.deletion_scheduled_at && new Date(org.deletion_scheduled_at) <= new Date());
    for (const org of due) {
      const result = await deleteOrganizationNow(org.organization_id, org.slug);
      if (!result.success) return result;
    }
    return { success: true, message: due.length ? `Se eliminaron ${due.length} organizaciones vencidas.` : "No hay eliminaciones vencidas." } as Result;
  }) as Promise<Result>;
}

/** Records the DIAN electronic invoice number issued for an approved payment. */
export async function markInvoiceIssued(eventId: number, invoiceNumber: string): Promise<Result> {
  return guard(async supabase => {
    const { error } = await supabase.rpc("admin_mark_invoice_issued", { p_event_id: eventId, p_invoice_number: invoiceNumber.trim() });
    if (error) return { success: false, error: error.message } as Result;
    revalidatePath("/admin/super");
    return { success: true, message: "Factura registrada." } as Result;
  }) as Promise<Result>;
}
