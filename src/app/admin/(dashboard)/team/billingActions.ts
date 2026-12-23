"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/tenancy/server";
import { nitCheckDigit } from "@/lib/legal";

export type BillingDetails = { legalName: string; taxIdType: string; taxId: string; email: string; address: string; city: string };

/** Saves who the electronic invoice is issued to. Owners and admins only (column grants + RLS). */
export async function saveBillingDetails(input: BillingDetails): Promise<{ success: boolean; error?: string; taxId?: string }> {
  try {
    const { supabase, organization } = await requireAdmin(["owner", "admin"]);
    const legalName = input.legalName.trim().replace(/\s+/g, " ");
    const taxIdType = ["NIT", "CC", "CE", "PAS"].includes(input.taxIdType) ? input.taxIdType : "NIT";
    let taxId = input.taxId.trim().toUpperCase().replace(/[^0-9A-Z-]/g, "");
    const email = input.email.trim().toLowerCase();
    if (legalName.length < 3) throw new Error("Escribe el nombre completo o la razón social.");
    if (!/^[0-9A-Z-]{4,20}$/.test(taxId)) throw new Error("Revisa el número de identificación.");
    if (taxIdType === "NIT") {
      // Accept "900123456" or "900123456-7"; the check digit must match the DIAN algorithm.
      const [base, dv] = taxId.split("-");
      const expected = nitCheckDigit(base);
      if (expected === null) throw new Error("El NIT debe tener solo números.");
      if (dv !== undefined && Number(dv) !== expected) throw new Error(`El dígito de verificación no coincide: para ${base} debería ser ${expected}.`);
      taxId = `${base.replace(/\D/g, "")}-${expected}`;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Escribe un correo válido para recibir las facturas.");
    if (input.address.trim().length < 5 || input.city.trim().length < 2) throw new Error("Completa la dirección y la ciudad.");
    const { error } = await supabase.from("organizations").update({
      billing_legal_name: legalName, billing_tax_id_type: taxIdType, billing_tax_id: taxId, billing_email: email,
      billing_address: input.address.trim(), billing_city: input.city.trim(), updated_at: new Date().toISOString(),
    }).eq("id", organization.organization_id);
    if (error) throw error;
    revalidatePath("/admin/team");
    return { success: true, taxId };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "No se pudieron guardar los datos." };
  }
}
