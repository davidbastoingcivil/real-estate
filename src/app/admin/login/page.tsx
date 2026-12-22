import { redirect } from "next/navigation";

/** The admin login moved to /login (shared by every organization). */
export default async function AdminLoginRedirect({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login?next=/admin");
}
