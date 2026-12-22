"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Copy, MailPlus, ShieldOff, Trash2, UserCheck } from "lucide-react";
import { roleLabel, type MemberRole } from "@/lib/tenancy/types";
import { inviteMember, revokeInvitation, updateMember } from "./actions";

export type TeamMember = { user_id: string; email: string; role: MemberRole; is_blocked: boolean; created_at: string };
export type TeamInvitation = { id: string; email: string; role: "admin" | "advisor"; token: string; expires_at: string };

export default function TeamManager({ canManage, currentUserId, members, invitations }: { canManage: boolean; currentUserId: string; members: TeamMember[]; invitations: TeamInvitation[] }) {
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "advisor">("advisor");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastLink, setLastLink] = useState("");

  const run = (action: () => Promise<{ success: true; inviteUrl?: string } | { success: false; error: string }>, done: string) => start(async () => {
    setError(""); setNotice("");
    const result = await action();
    if (!result.success) { setError(result.error); return; }
    setNotice(done);
    if (result.inviteUrl) setLastLink(result.inviteUrl);
  });

  const invite = (event: FormEvent) => {
    event.preventDefault();
    run(() => inviteMember(email, role, window.location.origin), "Invitación creada. Copia el enlace y compártelo con la persona invitada.");
    setEmail("");
  };
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); setNotice("Enlace copiado."); } catch { setError("No se pudo copiar; selecciona el enlace manualmente."); } };
  const inviteUrl = (token: string) => `${typeof window === "undefined" ? "" : window.location.origin}/onboarding/organization?invite=${token}`;

  return <section className="admin-form-card team-card">
    <h2>Equipo</h2>
    {error && <div className="admin-error" role="alert">{error}</div>}
    {notice && <div className="auth-notice" role="status">{notice}</div>}
    {lastLink && <div className="team-link"><code>{lastLink}</code><button type="button" className="button button-outline" onClick={() => copy(lastLink)}><Copy size={15}/> Copiar</button></div>}

    <table className="team-table">
      <thead><tr><th>Correo</th><th>Rol</th><th>Estado</th>{canManage && <th aria-label="Acciones"/>}</tr></thead>
      <tbody>{members.map(member => {
        const locked = member.role === "owner" || member.user_id === currentUserId;
        return <tr key={member.user_id}>
          <td>{member.email}{member.user_id === currentUserId && <small> (tú)</small>}</td>
          <td>{canManage && !locked
            ? <select value={member.role} disabled={pending} onChange={event => run(() => updateMember(member.user_id, { role: event.target.value as "admin" | "advisor" }), "Rol actualizado.")}>
                <option value="admin">{roleLabel.admin}</option><option value="advisor">{roleLabel.advisor}</option>
              </select>
            : roleLabel[member.role]}</td>
          <td>{member.is_blocked ? <span className="plan-status plan-status-suspended">Bloqueado</span> : <span className="plan-status plan-status-active">Activo</span>}</td>
          {canManage && <td className="team-actions">{!locked && <>
            <button type="button" className="icon-button" disabled={pending} title={member.is_blocked ? "Desbloquear" : "Bloquear acceso"}
              onClick={() => run(() => updateMember(member.user_id, { blocked: !member.is_blocked }), member.is_blocked ? "Acceso restablecido." : "Acceso bloqueado.")}>
              {member.is_blocked ? <UserCheck size={16}/> : <ShieldOff size={16}/>}</button>
            <button type="button" className="icon-button danger" disabled={pending} title="Retirar del equipo"
              onClick={() => { if (confirm(`¿Retirar a ${member.email} del equipo?`)) run(() => updateMember(member.user_id, { remove: true }), "Miembro retirado."); }}><Trash2 size={16}/></button>
          </>}</td>}
        </tr>;
      })}</tbody>
    </table>

    {canManage && <>
      <h3>Invitar a alguien</h3>
      <form className="team-invite" onSubmit={invite}>
        <label><span>Correo</span><input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="asesor@correo.com" autoComplete="off"/></label>
        <label><span>Rol</span><select value={role} onChange={event => setRole(event.target.value as "admin" | "advisor")}>
          <option value="advisor">Asesor: crea y edita inmuebles</option>
          <option value="admin">Administrador: además gestiona equipo y diseño</option>
        </select></label>
        <button className="button button-dark" disabled={pending}><MailPlus size={16}/> Crear invitación</button>
      </form>
      {invitations.length > 0 && <>
        <h3>Invitaciones pendientes</h3>
        <ul className="team-invitations">{invitations.map(invitation => <li key={invitation.id}>
          <span>{invitation.email} · {roleLabel[invitation.role]} · vence {new Date(invitation.expires_at).toLocaleDateString("es-CO")}</span>
          <button type="button" className="button button-outline" onClick={() => copy(inviteUrl(invitation.token))}><Copy size={15}/> Enlace</button>
          <button type="button" className="icon-button danger" disabled={pending} title="Revocar" onClick={() => run(() => revokeInvitation(invitation.id), "Invitación revocada.")}><Trash2 size={16}/></button>
        </li>)}</ul>
      </>}
    </>}
  </section>;
}
