import Link from "next/link";
import { Inbox, MessageCircle } from "lucide-react";
import { requireAdminPage } from "@/lib/tenancy/server";
import DeleteLeadButton from "./DeleteLeadButton";

export const metadata = { title: "Solicitudes" };

type LeadRow = {
  id: number; name: string; phone_number: string; lead_type: "property_inquiry" | "sell_property" | "rent_property";
  details: string | null; created_at: string; interested_property_id: number | null;
};

const typeLabel: Record<LeadRow["lead_type"], string> = {
  property_inquiry: "Interesado en comprar o arrendar",
  sell_property: "Quiere vender su inmueble",
  rent_property: "Quiere arrendar su inmueble",
};

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const { supabase, organization } = await requireAdminPage();
  let query = supabase.from("leads")
    .select("id,name,phone_number,lead_type,details,created_at,interested_property_id")
    .eq("organization_id", organization.organization_id)
    .order("created_at", { ascending: false })
    .limit(300);
  if (tipo && tipo in typeLabel) query = query.eq("lead_type", tipo);
  const { data, error } = await query;
  const leads = (data ?? []) as LeadRow[];
  const propertyIds = [...new Set(leads.map(lead => lead.interested_property_id).filter((id): id is number => id !== null))];
  const { data: properties } = propertyIds.length
    ? await supabase.from("properties").select("id,title,slug,property_code").in("id", propertyIds)
    : { data: [] };
  const byId = new Map((properties ?? []).map(property => [Number(property.id), property as { id: number; title: string; slug: string; property_code: string | null }]));
  const canDelete = organization.role !== "advisor";
  const filters: [string, string][] = [["", "Todas"], ["property_inquiry", "Compradores"], ["sell_property", "Vender"], ["rent_property", "Arrendar"]];

  return <section className="team-page">
    <header className="admin-page-title admin-cms-title">
      <div><div className="eyebrow"><span/> CLIENTES POTENCIALES</div><h1>Solicitudes</h1>
        <p>Personas que pidieron información desde tu sitio. Escríbeles por WhatsApp lo antes posible: la primera hora es la que más convierte.</p></div>
    </header>
    <nav className="leads-filters" aria-label="Filtrar solicitudes">{filters.map(([value, label]) =>
      <Link key={value || "all"} href={value ? `/admin/leads?tipo=${value}` : "/admin/leads"} className={(tipo ?? "") === value ? "active" : ""}>{label}</Link>)}</nav>
    {error && <div className="admin-error" role="alert">No se pudieron cargar las solicitudes: {error.message}</div>}
    {!leads.length && !error ? <div className="admin-form-card team-card leads-empty"><Inbox size={28}/><b>Aún no hay solicitudes</b><span>Cuando alguien deje sus datos en una ficha, en «Vender» o en «Arrendar», aparecerá aquí.</span></div>
      : <ul className="leads-list">{leads.map(lead => {
        const property = lead.interested_property_id ? byId.get(lead.interested_property_id) : undefined;
        const phone = lead.phone_number.replace(/\D/g, "");
        const greeting = encodeURIComponent(`Hola ${lead.name.split(" ")[0]}, te escribo de ${organization.name}${property ? ` por tu interés en «${property.title}»` : " por la solicitud que dejaste en nuestro sitio"}.`);
        return <li key={lead.id} className="admin-form-card lead-item">
          <div className="lead-item-head">
            <div><b>{lead.name}</b><small>{typeLabel[lead.lead_type]} · {new Date(lead.created_at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" })}</small></div>
            <div className="lead-item-actions">
              <a className="button button-dark" href={`https://wa.me/${phone.length === 10 ? `57${phone}` : phone}?text=${greeting}`} target="_blank" rel="noreferrer"><MessageCircle size={15}/> WhatsApp</a>
              {canDelete && <DeleteLeadButton id={lead.id} name={lead.name}/>}
            </div>
          </div>
          <p className="lead-item-phone">{lead.phone_number}</p>
          {property && <p>Inmueble: <Link href={`/propiedades/${property.slug}`} target="_blank">{property.title}{property.property_code ? ` (${property.property_code})` : ""}</Link></p>}
          {lead.details && <p className="lead-item-details">{lead.details}</p>}
        </li>;
      })}</ul>}
  </section>;
}
