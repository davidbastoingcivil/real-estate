"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, LoaderCircle, Users } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { normalizeSlug } from "@/lib/tenancy/types";
import { acceptInvitation, createOrganization, setOrganizationLogo } from "./actions";

export default function OrganizationWizard({ email, invite }: { email: string; invite: string | null }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [customSlug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  // Until the user edits it, the address follows the name.
  const slug = slugTouched ? customSlug : normalizeSlug(name);
  const [primary, setPrimary] = useState("#0f1115");
  const [accent, setAccent] = useState("#d4af37");
  const [logo, setLogo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function join() {
    if (!invite) return;
    setBusy(true); setError("");
    const result = await acceptInvitation(invite);
    if (!result.success) { setError(result.error); setBusy(false); return; }
    router.replace("/admin");
    router.refresh();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const result = await createOrganization({
        name, slug, primaryColor: primary, accentColor: accent,
        whatsapp: String(form.get("whatsapp") ?? ""), customDomain: String(form.get("domain") ?? ""),
      });
      if (!result.success) { setError(result.error); return; }
      if (logo) {
        const supabase = getSupabaseClient();
        const extension = logo.name.split(".").pop()?.toLowerCase() || "png";
        const path = `${result.organizationId}/branding/logo-${Date.now()}.${extension}`;
        const upload = await supabase?.storage.from("property-images").upload(path, logo, { upsert: false, contentType: logo.type });
        if (supabase && !upload?.error) await setOrganizationLogo(result.organizationId, supabase.storage.from("property-images").getPublicUrl(path).data.publicUrl);
      }
      router.replace("/admin?welcome=1");
      router.refresh();
    } finally { setBusy(false); }
  }

  if (invite) return <section className="admin-login-card auth-card">
    <div className="admin-lock"><Users size={20}/></div>
    <span className="eyebrow">INVITACIÓN</span>
    <h1>Únete a la inmobiliaria</h1>
    <p>Aceptarás la invitación con el correo <b>{email}</b>.</p>
    {error && <div className="admin-error" role="alert">{error}</div>}
    <button className="button button-dark" type="button" onClick={() => void join()} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15}/> Uniéndote…</> : <><Check size={16}/> Aceptar invitación</>}</button>
  </section>;

  return <section className="admin-login-card auth-card onboarding-card">
    <div className="admin-lock"><Building2 size={20}/></div>
    <span className="eyebrow">PASO FINAL · TU MARCA</span>
    <h1>Crea tu inmobiliaria</h1>
    <p>Quedará vinculada a <b>{email}</b> como dueño. Podrás cambiar estos datos después en «Diseño del sitio».</p>
    {error && <div className="admin-error" role="alert">{error}</div>}
    <form onSubmit={submit}>
      <label htmlFor="org-name">Nombre comercial</label>
      <input id="org-name" required minLength={3} maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Inmobiliaria Andes"/>
      <label htmlFor="org-slug">Dirección de tu sitio</label>
      <div className="onboarding-slug"><input id="org-slug" required value={slug} onChange={event => { setSlugTouched(true); setSlug(normalizeSlug(event.target.value)); }} placeholder="inmobiliaria-andes"/><span>.tu-plataforma</span></div>
      <label htmlFor="org-whatsapp">WhatsApp comercial (con indicativo)</label>
      <input id="org-whatsapp" name="whatsapp" inputMode="tel" placeholder="573001234567"/>
      <label htmlFor="org-domain">Dominio propio (opcional)</label>
      <input id="org-domain" name="domain" placeholder="inmobiliariaandes.com.co"/>
      <div className="onboarding-colors">
        <label>Color principal<input type="color" value={primary} onChange={event => setPrimary(event.target.value)}/></label>
        <label>Color de acento<input type="color" value={accent} onChange={event => setAccent(event.target.value)}/></label>
      </div>
      <label htmlFor="org-logo">Logo (PNG, JPG o SVG, opcional)</label>
      <input id="org-logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={event => setLogo(event.target.files?.[0] ?? null)}/>
      <button className="button button-dark" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15}/> Creando…</> : "Crear mi inmobiliaria"}</button>
    </form>
  </section>;
}
