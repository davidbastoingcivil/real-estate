import { redirect } from "next/navigation";
import { getAccountState } from "@/lib/tenancy/server";
import { isOperational } from "@/lib/tenancy/types";
import OrganizationWizard from "./OrganizationWizard";

export const metadata = { title: "Crea tu inmobiliaria" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const { invite } = await searchParams;
  const state = await getAccountState();
  if (!state.user) redirect(`/login?next=${encodeURIComponent(invite ? `/onboarding/organization?invite=${invite}` : "/onboarding/organization")}`);
  if (state.emailBlocked) redirect("/billing-locked?reason=blocked");
  if (!invite && state.organizations.some(org => isOperational(org.billing_status) && !org.is_blocked && !org.deletion_scheduled_at)) redirect("/admin");
  if (!invite && state.organizations.length) redirect("/billing-locked");
  return <main className="admin-login-page auth-page">
    <OrganizationWizard email={state.user.email ?? ""} invite={invite ?? null}/>
  </main>;
}
