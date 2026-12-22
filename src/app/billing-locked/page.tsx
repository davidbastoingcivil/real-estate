import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { getAccountState } from "@/lib/tenancy/server";
import { billingStatusLabel } from "@/lib/tenancy/types";
import SignOutButton from "./SignOutButton";

export const metadata = { title: "Acceso suspendido" };

export default async function BillingLockedPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const state = await getAccountState();
  const org = state.organizations[0];
  const title = reason === "blocked" ? "Este correo está bloqueado"
    : reason === "member" ? "Tu acceso fue bloqueado"
    : org?.deletion_scheduled_at ? "La inmobiliaria está programada para eliminación"
    : "La cuenta de la inmobiliaria está suspendida";
  const detail = reason === "blocked" ? "El administrador de la plataforma bloqueó este correo. Si crees que es un error, escríbenos para revisarlo."
    : reason === "member" ? "El dueño de la inmobiliaria bloqueó tu usuario. Pídele que te habilite de nuevo."
    : org?.deletion_scheduled_at ? `Los datos se eliminarán de forma definitiva el ${new Date(org.deletion_scheduled_at).toLocaleDateString("es-CO", { dateStyle: "long" })}. Contáctanos antes de esa fecha si quieres recuperarla o exportar tu información.`
    : org ? `Estado: ${billingStatusLabel[org.billing_status]}.${org.suspended_reason ? ` Motivo: ${org.suspended_reason}.` : ""} El sitio público, el panel y los informes PDF están pausados hasta regularizar la cuenta.`
    : "No encontramos una inmobiliaria activa para tu cuenta.";
  return <main className="admin-login-page auth-page">
    <section className="admin-login-card auth-card">
      <div className="admin-lock is-warning"><LockKeyhole size={20}/></div>
      <span className="eyebrow">ACCESO PAUSADO</span>
      <h1>{title}</h1>
      <p>{detail}</p>
      <div className="auth-actions">
        {state.user && <SignOutButton/>}
        {!state.user && <Link className="button button-dark" href="/login">Ir al acceso</Link>}
      </div>
    </section>
  </main>;
}
