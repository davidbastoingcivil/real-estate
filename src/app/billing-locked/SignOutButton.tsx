"use client";

import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase/client";

export default function SignOutButton() {
  const router = useRouter();
  return <button type="button" className="button button-outline" onClick={async () => { await getSupabaseClient()?.auth.signOut(); router.replace("/login"); router.refresh(); }}>Cerrar sesión</button>;
}
