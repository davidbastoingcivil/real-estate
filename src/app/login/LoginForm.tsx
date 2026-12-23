"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, LoaderCircle, Mail, MailCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase/client";
import { LEGAL_VERSION } from "@/lib/legal";

type Mode = "password" | "code" | "signup" | "reset";

const tabs: { id: Mode; label: string; icon: typeof KeyRound }[] = [
  { id: "password", label: "Contraseña", icon: KeyRound },
  { id: "code", label: "Enlace o código", icon: Mail },
  { id: "signup", label: "Crear cuenta", icon: UserPlus },
];

function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/onboarding/organization";
}

function friendlyError(code: string | undefined, message: string) {
  if (code === "invalid_credentials") return "Correo o contraseña incorrectos.";
  if (code === "email_not_confirmed") return "Confirma tu correo con el enlace que te enviamos antes de ingresar.";
  if (code === "user_already_exists") return "Ya existe una cuenta con ese correo. Inicia sesión o usa el enlace por correo.";
  if (code === "weak_password") return "La contraseña es débil o apareció en filtraciones conocidas. Usa al menos 10 caracteres combinando letras, números y símbolos.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return "Se enviaron demasiados correos. Espera un minuto e inténtalo de nuevo.";
  if (code === "otp_expired") return "El código venció o no es correcto. Pide uno nuevo.";
  return message || "No se pudo completar el acceso. Inténtalo de nuevo.";
}

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const initialMode = params.get("mode");
  const [mode, setMode] = useState<Mode>(initialMode === "signup" || initialMode === "reset" ? initialMode : "password");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("error") === "callback" ? "El enlace de acceso no es válido o ya se usó. Pide uno nuevo." : "");
  const [notice, setNotice] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  const callbackUrl = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function run(task: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await task(); } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo completar el acceso."); }
    finally { setBusy(false); }
  }

  function client() {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("La plataforma no está conectada a Supabase.");
    return supabase;
  }

  async function afterSignIn() {
    router.replace(next);
    router.refresh();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const address = String(form.get("email") ?? email).trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const code = String(form.get("code") ?? "").replace(/\D/g, "");
    void run(async () => {
      const supabase = client();
      if (mode === "password") {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: address, password });
        if (signInError) throw new Error(friendlyError(signInError.code, signInError.message));
        await afterSignIn();
      } else if (mode === "reset") {
        // The e-mail link goes through /auth/callback, which opens a recovery session, then to the new-password page.
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth/nueva-clave")}`,
        });
        if (resetError) throw new Error(friendlyError(resetError.code, resetError.message));
        setEmail(address);
        setNotice("Si el correo tiene una cuenta, te llegará un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.");
      } else if (mode === "code" && codeSent && code) {
        const { error: verifyError } = await supabase.auth.verifyOtp({ email: address, token: code, type: "email" });
        if (verifyError) throw new Error(friendlyError(verifyError.code, verifyError.message));
        await afterSignIn();
      } else if (mode === "code") {
        const { error: otpError } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: false, emailRedirectTo: callbackUrl() } });
        if (otpError) throw new Error(friendlyError(otpError.code, otpError.message));
        setEmail(address);
        setCodeSent(true);
        setNotice("Te enviamos un correo con un enlace de acceso y un código de 6 dígitos. Abre el enlace o escribe el código aquí.");
      } else {
        if (password.length < 10) throw new Error("La contraseña debe tener al menos 10 caracteres.");
        if (password !== String(form.get("confirm") ?? "")) throw new Error("Las contraseñas no coinciden.");
        if (form.get("terms") !== "on") throw new Error("Acepta los términos y la política de datos para crear la cuenta.");
        const { data, error: signUpError } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: callbackUrl(), data: { terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() } } });
        if (signUpError) throw new Error(friendlyError(signUpError.code, signUpError.message));
        if (data.session) { await afterSignIn(); return; }
        setNotice("Cuenta creada. Revisa tu correo y confirma la dirección para continuar con la creación de tu inmobiliaria.");
      }
    });
  }

  return <section className="admin-login-card auth-card">
    <div className="admin-lock"><KeyRound size={20}/></div>
    <span className="eyebrow">PLATAFORMA INMOBILIARIA</span>
    <h1>{mode === "signup" ? "Crea tu cuenta" : mode === "reset" ? "Recupera tu contraseña" : "Accede a tu panel"}</h1>
    <p>{mode === "signup"
      ? "Con tu correo verificado podrás crear tu inmobiliaria, publicar inmuebles y generar informes."
      : mode === "reset"
        ? "Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva."
        : "Ingresa con el correo de tu inmobiliaria para administrar inmuebles, asesores e informes."}</p>
    <div className="auth-tabs" role="tablist" aria-label="Forma de acceso">
      {tabs.map(tab => <button key={tab.id} type="button" role="tab" aria-selected={mode === tab.id || (mode === "reset" && tab.id === "password")} className={mode === tab.id || (mode === "reset" && tab.id === "password") ? "is-active" : ""}
        onClick={() => { setMode(tab.id); setError(""); setNotice(""); setCodeSent(false); }}><tab.icon size={15}/>{tab.label}</button>)}
    </div>
    {error && <div className="admin-error" role="alert">{error}</div>}
    {notice && <div className="auth-notice" role="status"><MailCheck size={16}/>{notice}</div>}
    <form onSubmit={submit}>
      <label htmlFor="email">Correo electrónico</label>
      <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="tu@inmobiliaria.co" readOnly={mode === "code" && codeSent}/>
      {(mode === "password" || mode === "signup") && <>
        <label htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 10 : undefined}/>
      </>}
      {mode === "signup" && <>
        <label htmlFor="confirm">Confirma la contraseña</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10}/>
        <label className="auth-terms"><input type="checkbox" name="terms" required/><span>Acepto los <Link href="/terminos" target="_blank">términos y condiciones</Link> de la plataforma y la <Link href="/privacidad" target="_blank">política de tratamiento de datos</Link>.</span></label>
      </>}
      {mode === "code" && codeSent && <>
        <label htmlFor="code">Código de 6 dígitos</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6,8}" placeholder="123456"/>
      </>}
      <button className="button button-dark" type="submit" disabled={busy}>
        {busy ? <><LoaderCircle size={15} className="spin"/> Procesando…</>
          : mode === "password" ? "Ingresar"
          : mode === "code" ? (codeSent ? "Verificar código" : "Enviar enlace y código")
          : mode === "reset" ? "Enviar enlace de recuperación"
          : "Crear cuenta"}
      </button>
      {mode === "password" && <button type="button" className="auth-link" onClick={() => { setMode("reset"); setError(""); setNotice(""); }}>¿Olvidaste tu contraseña?</button>}
      {mode === "reset" && <button type="button" className="auth-link" onClick={() => { setMode("password"); setError(""); setNotice(""); }}>Volver a ingresar con contraseña</button>}
      {mode === "code" && codeSent && <button type="button" className="auth-link" onClick={() => { setCodeSent(false); setNotice(""); }}>Usar otro correo o reenviar</button>}
    </form>
    <small>Acceso protegido por Supabase Auth con verificación de correo. Si tu correo fue bloqueado o la cuenta está suspendida, verás el motivo al ingresar.</small>
  </section>;
}
