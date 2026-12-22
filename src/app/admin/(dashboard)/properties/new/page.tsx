import PropertyForm from "@/components/admin/PropertyForm";
import { requireAdminPage } from "@/lib/tenancy/server";

export default async function NewPropertyPage() {
  const { supabase, organization } = await requireAdminPage();
  const { data } = await supabase.from("property_types").select("id,label").order("sort_order");
  return <PropertyForm propertyTypes={data || []} organizationId={organization.organization_id}/>;
}
