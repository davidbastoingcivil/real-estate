"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CirclePlay, LoaderCircle, PauseCircle, RotateCcw, Trash2, UserX } from "lucide-react";
import { billingStatusLabel, type BillingStatus } from "@/lib/tenancy/types";
import { cancelDeletion, deleteOrganizationNow, purgeExpiredOrganizations, scheduleDeletion, setEmailBlocked, setOrganizationStatus } from "./actions";

export type GovernanceOrganization = {
  organization_id: string;
  name: string;
  slug: string;
  owner_email: string | null;
  billing_status: BillingStatus;
  suspended_reason: string | null;
  plan_code: string;
  property_count: number;
  member_count: number;
  last_sign_in_at: string | null;
  created_at: string;
  deletion_scheduled_at: string | null;
  owner_blocked: boolean;
  is_default: boolean;
};

type Dialog = { kind: "delete"; org: GovernanceOrganization } | { kind: "suspend"; org: GovernanceOrganization } | null;

const date = (value: string | null) => value ? new Date(value).toLocaleDateString("es-CO", { dateStyle: "medium" }) : "—";

export default function GovernanceTable({ organizations, blockedEmails }: { organizations: GovernanceOrganization[]; blockedEmails: { email: string; reason: string | null; created_at: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [confirm, setConfirm] = useState("");
  const [reason, setReason] = useState("");
  const [blockEmail, setBlockEmail] = useState(false);
  const [immediate, setImmediate] = useState(false);

  function act(task: () => Promise<{ success: true; message: string } | { success: false; error: string }>) {
    setMessage(null);
    start(async () => {
      const result = await task();
      setMessage(result.success ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.success) { setDialog(null); setConfirm(""); setReason(""); setBlockEmail(false); setImmediate(false); router.refresh(); }
    });
  }

  return <>
    {message && <div className={message.ok ? "auth-notice" : "admin-error"} role="status">{message.text}</div>}
    <section className="admin-form-card super-table-card">
      <div className="super-table-head"><h2>Organizaciones</h2><button type="button" className="button button-outline" disabled={pending} onClick={() => act(purgeExpiredOrganizations)}><Trash2 size={15}/> Purgar vencidas</button></div>
      <div className="super-table-scroll">
        <table className="super-table">
          <thead><tr><th>Organización</th><th>Dueño</th><th>Estado</th><th>Inmuebles</th><th>Usuarios</th><th>Último acceso</th><th>Acciones</th></tr></thead>
          <tbody>{organizations.map(org => <tr key={org.organization_id}>
            <td><b>{org.name}</b><small>{org.slug} · plan {org.plan_code}</small></td>
            <td>{org.owner_email ?? "—"}{org.owner_blocked && <span className="super-pill is-danger">correo bloqueado</span>}</td>
            <td><span className={`super-pill is-${org.billing_status}`}>{billingStatusLabel[org.billing_status]}</span>
              {org.deletion_scheduled_at && <small className="super-danger">Se elimina el {date(org.deletion_scheduled_at)}</small>}
              {org.suspended_reason && <small>{org.suspended_reason}</small>}</td>
            <td>{org.property_count}</td>
            <td>{org.member_count}</td>
            <td>{date(org.last_sign_in_at)}</td>
            <td className="super-actions">
              {org.is_default ? <small>Organización principal (protegida)</small> : <>
              {org.billing_status === "active" || org.billing_status === "past_due"
                ? <button type="button" title="Suspender" disabled={pending} onClick={() => { setDialog({ kind: "suspend", org }); setReason(""); }}><PauseCircle size={15}/> Suspender</button>
                : !org.deletion_scheduled_at && <button type="button" title="Reactivar" disabled={pending} onClick={() => act(() => setOrganizationStatus(org.organization_id, "active", "", false))}><CirclePlay size={15}/> Reactivar</button>}
              {org.owner_email && (org.owner_blocked
                ? <button type="button" disabled={pending} onClick={() => act(() => setEmailBlocked(org.owner_email!, false, ""))}><RotateCcw size={15}/> Desbloquear correo</button>
                : <button type="button" disabled={pending} onClick={() => act(() => setEmailBlocked(org.owner_email!, true, "Bloqueo desde el panel maestro"))}><UserX size={15}/> Bloquear correo</button>)}
              {org.deletion_scheduled_at
                ? <button type="button" disabled={pending} onClick={() => act(() => cancelDeletion(org.organization_id))}><RotateCcw size={15}/> Cancelar eliminación</button>
                : null}
              <button type="button" className="is-danger" disabled={pending} onClick={() => { setDialog({ kind: "delete", org }); setConfirm(""); setImmediate(false); }}><Trash2 size={15}/> Eliminar</button>
              </>}
            </td>
          </tr>)}</tbody>
        </table>
        {!organizations.length && <p className="super-empty">Aún no hay organizaciones.</p>}
      </div>
    </section>

    <section className="admin-form-card super-blocked">
      <h2><Ban size={18}/> Correos bloqueados</h2>
      {blockedEmails.length ? <ul>{blockedEmails.map(entry => <li key={entry.email}><b>{entry.email}</b><small>{entry.reason ?? "Sin motivo"} · {date(entry.created_at)}</small>
        <button type="button" disabled={pending} onClick={() => act(() => setEmailBlocked(entry.email, false, ""))}>Desbloquear</button></li>)}</ul> : <p>No hay correos bloqueados.</p>}
    </section>

    {dialog && <div className="location-picker-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(null); }}>
      <section className="location-picker super-dialog" role="dialog" aria-modal="true" aria-labelledby="super-dialog-title">
        {dialog.kind === "suspend" ? <>
          <h2 id="super-dialog-title">Suspender «{dialog.org.name}»</h2>
          <p>El sitio público, el panel y los informes PDF de esta inmobiliaria dejan de responder de inmediato. Sus datos se conservan.</p>
          <label>Motivo (lo verá el dueño)<input value={reason} onChange={event => setReason(event.target.value)} placeholder="Pago vencido desde el 1 de diciembre"/></label>
          <label className="super-check"><input type="checkbox" checked={blockEmail} onChange={event => setBlockEmail(event.target.checked)}/> Bloquear también el correo del dueño ({dialog.org.owner_email})</label>
          <div className="location-picker-actions">
            <button type="button" className="button button-outline" onClick={() => setDialog(null)}>Cancelar</button>
            <button type="button" className="button button-dark" disabled={pending} onClick={() => act(() => setOrganizationStatus(dialog.org.organization_id, "suspended", reason, blockEmail))}>{pending ? <LoaderCircle className="spin" size={15}/> : <PauseCircle size={15}/>} Suspender ahora</button>
          </div>
        </> : <>
          <h2 id="super-dialog-title">Eliminar «{dialog.org.name}»</h2>
          <p>Se borran la organización, sus usuarios vinculados, inmuebles, datos oficiales, valoraciones, leads y archivos. Por defecto se programa a 30 días (el acceso se corta ya y se puede cancelar).</p>
          <label className="super-check"><input type="checkbox" checked={immediate} onChange={event => setImmediate(event.target.checked)}/> Eliminar ahora, sin periodo de gracia (irreversible)</label>
          <label>Escribe <b>{dialog.org.slug}</b> para confirmar<input value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="off"/></label>
          <div className="location-picker-actions">
            <button type="button" className="button button-outline" onClick={() => setDialog(null)}>Cancelar</button>
            <button type="button" className="button button-danger" disabled={pending || confirm !== dialog.org.slug}
              onClick={() => act(() => immediate ? deleteOrganizationNow(dialog.org.organization_id, confirm) : scheduleDeletion(dialog.org.organization_id, confirm))}>
              {pending ? <LoaderCircle className="spin" size={15}/> : <Trash2 size={15}/>} {immediate ? "Eliminar definitivamente" : "Programar eliminación"}
            </button>
          </div>
        </>}
      </section>
    </div>}
  </>;
}
