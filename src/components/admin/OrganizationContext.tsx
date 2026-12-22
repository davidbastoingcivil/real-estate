"use client";

import { createContext, useContext, type ReactNode } from "react";

export type AdminOrganization = { id: string; slug: string; name: string; role: "owner" | "admin" | "advisor"; isDefault: boolean };

const OrganizationContext = createContext<AdminOrganization | null>(null);

export function OrganizationProvider({ value, children }: { value: AdminOrganization; children: ReactNode }) {
  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

/** Active organization of the admin session, resolved on the server by requireAdminPage. */
export function useAdminOrganization() {
  const value = useContext(OrganizationContext);
  if (!value) throw new Error("useAdminOrganization must be used inside OrganizationProvider.");
  return value;
}
