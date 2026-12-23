"use client";
import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { LegalIdentity } from "@/lib/legal";

/** Legal identity of the platform operator (default organization), via the public platform_legal() RPC. */
export function usePlatformLegal() {
  const [legal, setLegal] = useState<LegalIdentity | null>(null);
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void supabase.rpc("platform_legal").then(({ data }: { data: LegalIdentity | null }) => { if (!cancelled && data) setLegal(data); });
    return () => { cancelled = true; };
  }, []);
  return legal;
}
