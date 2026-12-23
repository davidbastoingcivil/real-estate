import type { SupabaseClient } from "@supabase/supabase-js";
import { formatLegalId } from "@/lib/legal";

/** Brand of an organization as printed on PDFs (cover, headers, footers, advisor block). */
export type ReportBrand = {
  name: string;
  subtitle: string;
  mark: string;
  /** "Nombre o razón social · NIT/C.C." from the legal settings; empty when not configured. */
  issuer: string;
  advisor: { name: string; role: string; whatsapp: string };
};

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function brandFromSettings(settings: Record<string, unknown> | null | undefined): ReportBrand {
  const data = settings ?? {};
  const name = text(data.brandName) || "Inmobiliaria";
  const mark = (text(data.brandMark) || name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2)).toUpperCase().slice(0, 3);
  return {
    name,
    subtitle: text(data.brandSubtitle) || "Real Estate",
    mark,
    issuer: [text(data.legalName), formatLegalId({ legalIdType: text(data.legalIdType), legalId: text(data.legalId) })].filter(Boolean).join(" · "),
    advisor: {
      name: (text(data.contactName) || name).replace(/\s+/g, " "),
      role: text(data.contactRole) || "Asesor inmobiliario",
      whatsapp: text(data.whatsappPhone).replace(/\D/g, ""),
    },
  };
}

/** Reads the public brand settings of one organization (RLS: public while it is operational). */
export async function loadOrganizationBrand(supabase: SupabaseClient, organizationId: string): Promise<ReportBrand> {
  const { data } = await supabase.from("site_settings").select("data").eq("organization_id", organizationId).eq("id", "brand").maybeSingle();
  return brandFromSettings(data?.data && typeof data.data === "object" ? data.data as Record<string, unknown> : null);
}
