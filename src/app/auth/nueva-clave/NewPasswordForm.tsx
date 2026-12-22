"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";

/** Reached from the recovery e-mail: /auth/callback already opened a session for this user. */
export default function NewPasswordForm() {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "expired">(() => getSupabaseClient() ? "checking" : "expired");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      if (data.user) { setEmail(data.user.email ?? ""); setState("ready"); } else setState("expired");
    });
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    setError("");
    if (password.length < 10) { setError("La contraseña debe tener al menos 10 caracteres."); return; }
    if (password !== String(form.get("confirm") ?? "")) { setError("Las contraseñas no coinciden."); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setError("La plataforma no está conectada a Supabase."); return; }
    setBusy(true);
    void supabase.auth.updateUser({ password }).then(({ error: updateError }: { error: { code?: string; message: string } | null }) => {
      setBusy(false);
      if (updateError) {
        setError(updateError.code === "weak_password"
          ? "La contraseña es débil o apareció en filtraciones conocidas. Combina letras, números y símbolos."
          : updateError.code === "same_password" ? "Usa una contraseña distinta a la anterior." : updateError.message);
        return;
      }
      router.replace("/admin");
      router.refresh();
    });
  }

  return <section className="admin-login-card auth-card">
    <div className="admin-lock"><KeyRound size={20}/></div>
    <span className="eyebrow">RECUPERAR ACCESO</span>
    <h1>Crea una contraseña nueva</h1>
    {state === "checking" && <p><LoaderCircle size={15} className="spin"/> Verificando el enlace…</p>}
    {state === "expired" && <>
      <p>El enlace venció o ya se usó. Pide uno nuevo desde la pantalla de acceso.</p>
      <div className="auth-actions"><Link className="button button-dark" href="/login?mode=reset">Pedir un enlace nuevo</Link></div>
    </>}
    {state === "ready" && <>
      <p>Cuenta: <b>{email}</b>. Usa al menos 10 caracteres combinando letras, números y símbolos.</p>
      {error && <div className="admin-error" role="alert">{error}</div>}
      <form onSubmit={submit}>
        <label htmlFor="password">Contraseña nueva</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10}/>
        <label htmlFor="confirm">Confirma la contraseña</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10}/>
        <button className="button button-dark" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={15} className="spin"/> Guardando…</> : "Guardar y entrar"}</button>
      </form>
    </>}
  </section>;
}
