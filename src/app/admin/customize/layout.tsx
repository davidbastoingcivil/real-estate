import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { OrganizationProvider } from "@/components/admin/OrganizationContext";
import { requireAdminPage } from "@/lib/tenancy/server";

export default async function AdminCustomizationLayout({ children }: { children: ReactNode }) {
  const { organization } = await requireAdminPage();
  // The site editor changes the public brand: owners and admins only.
  if (organization.role === "advisor") redirect("/admin");
  return <OrganizationProvider value={{ id: organization.organization_id, slug: organization.slug, name: organization.name, role: organization.role, isDefault: organization.is_default }}>{children}</OrganizationProvider>;
}
