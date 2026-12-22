"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteLead } from "./actions";

export default function DeleteLeadButton({ id, name }: { id: number; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return <button type="button" className="icon-button danger" disabled={pending} title="Borrar solicitud"
    onClick={() => { if (!confirm(`¿Borrar la solicitud de ${name}? Esta acción no se puede deshacer.`)) return;
      start(async () => { const result = await deleteLead(id); if (!result.success) alert(result.error); router.refresh(); }); }}>
    <Trash2 size={16}/></button>;
}
