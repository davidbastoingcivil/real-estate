import { notFound } from "next/navigation";
import PropertyForm, { type PropertyFormData } from "@/components/admin/PropertyForm";
import BogotaCadastralImport from "@/components/admin/BogotaCadastralImport";
import { requireAdminPage } from "@/lib/tenancy/server";

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const { supabase, organization } = await requireAdminPage();
  const [{ data, error }, { data: propertyTypes }] = await Promise.all([
    // Select the available row shape so the editor remains reachable while a
    // database migration is pending. Optional fields default below.
    supabase.from("properties").select("*")
      .eq("id", id).eq("organization_id", organization.organization_id).maybeSingle(),
    supabase.from("property_types").select("id,label").order("sort_order"),
  ]);
  if (error) return <section className="admin-error" role="alert"><h1>No se pudo cargar este inmueble</h1><p>El panel encontró un problema al consultar Supabase. Revisa que este entorno tenga aplicadas las migraciones y las variables de conexión.</p><small>{error.message}</small></section>;
  if (!data) notFound();
  const lowerStatus = data.status.toLocaleLowerCase("es");
  const status: PropertyFormData["status"] = !data.is_published ? "Oculto" : lowerStatus.includes("vendido") ? "Vendido" : lowerStatus.includes("arriendo") ? "En arriendo" : "Disponible";
  const initialData: PropertyFormData = {
    id: data.id,
    title: data.title,
    description: data.description || "",
    price: Number(data.price),
    property_code: data.property_code || "",
    periodicity: data.periodicity === "Mensual" ? "Mensual" : "Único",
    type: data.type,
    area_sqm: Number(data.area),
    bedrooms: Number(data.bedrooms || 0),
    bathrooms: Number(data.bathrooms || 0),
    garage_spaces: Number(data.garage_spaces || 0),
    location_text: data.location,
    status,
    lat: Number(data.lat || 0),
    lng: Number(data.lng || 0),
    cadastral_id: data.cadastral_id || "",
    chip: data.chip || "",
    national_cadastral_number: data.national_cadastral_number || "",
    real_estate_registration: data.real_estate_registration || "",
    stratum: data.stratum ?? null,
    cadastral_appraisal: data.cadastral_appraisal === null ? null : Number(data.cadastral_appraisal),
    official_lot_area: data.official_lot_area === null ? null : Number(data.official_lot_area),
    official_built_area: data.official_built_area === null ? null : Number(data.official_built_area),
    deposits: Number(data.deposits || 0),
    images: (data.images || []) as string[],
    audio_tours: (data.audio_tours || []) as PropertyFormData["audio_tours"],
    video_presentations: (data.video_presentations || []) as PropertyFormData["video_presentations"],
    dossier: (data.dossier || {}) as PropertyFormData["dossier"],
    municipality: data.municipality || "",
    municipality_code: data.municipality_code || "",
    department: data["ubicación"] || "",
    features: (data.features || []) as string[],
    categories: (data.categories || ["Buy"]) as PropertyFormData["categories"],
    payment: (data.payment || []) as string[],
    featured: Boolean(data.featured),
  };
  return <>
    <PropertyForm initialData={initialData} propertyTypes={propertyTypes || []} organizationId={organization.organization_id}/>
    {(!data.municipality_code || data.municipality_code === "11001") && <BogotaCadastralImport propertyId={id}/>}
  </>;
}
