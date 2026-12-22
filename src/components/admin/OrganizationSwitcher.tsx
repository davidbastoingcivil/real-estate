"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { switchOrganization } from "@/app/onboarding/organization/actions";

/** Shown only to users who belong to more than one organization. */
export default function OrganizationSwitcher({ current, organizations }: { current: string; organizations: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (organizations.length < 2) return null;
  return <label className="admin-org-switcher">
    <span>Organización</span>
    <select value={current} disabled={pending} onChange={event => start(async () => { await switchOrganization(event.target.value); router.refresh(); })}>
      {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
    </select>
  </label>;
}
