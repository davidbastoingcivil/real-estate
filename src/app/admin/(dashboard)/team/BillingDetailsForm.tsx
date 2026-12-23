"use client";
import { useState, useTransition } from "react";
import { saveBillingDetails, type BillingDetails } from "./billingActions";

export default function BillingDetailsForm({ initial, complete }: { initial: BillingDetails; complete: boolean }) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(!complete);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (key: keyof BillingDetails) => (event: { target: { value: string } }) => setValue(current => ({ ...current, [key]: event.target.value }));

  if (!open) return <div className="billing-summary">
    <div><small>Facturar a</small><b>{value.legalName}</b><span>{value.taxIdType} {value.taxId} · {value.email}</span></div>
    <button type="button" className="button button-outline" onClick={() => setOpen(true)}>Editar</button>
  </div>;

  return <form className="billing-form" onSubmit={event => {
    event.preventDefault();
    start(async () => {
      const result = await saveBillingDetails(value);
      setMessage(result.success ? { kind: "ok", text: "Datos de facturación guardados." } : { kind: "error", text: result.error ?? "Error" });
      if (result.success) { setValue(current => ({ ...current, taxId: result.taxId ?? current.taxId })); setOpen(false); }
    });
  }}>
    <p className="plan-note">La factura electrónica se emite con estos datos. Si eres empresa, usa la razón social y el NIT del RUT.</p>
    {message && <div className={message.kind === "ok" ? "plan-payment-notice" : "admin-error"} role="status">{message.text}</div>}
    <div className="admin-form-grid">
      <label className="admin-field">Nombre o razón social<input required value={value.legalName} onChange={field("legalName")}/></label>
      <label className="admin-field">Tipo de documento<select value={value.taxIdType} onChange={field("taxIdType")}><option value="NIT">NIT</option><option value="CC">Cédula de ciudadanía</option><option value="CE">Cédula de extranjería</option><option value="PAS">Pasaporte</option></select></label>
      <label className="admin-field">Número{value.taxIdType === "NIT" ? " (con o sin dígito de verificación)" : ""}<input required value={value.taxId} onChange={field("taxId")} placeholder={value.taxIdType === "NIT" ? "900123456-7" : ""}/></label>
      <label className="admin-field">Correo para facturas<input required type="email" value={value.email} onChange={field("email")}/></label>
      <label className="admin-field">Dirección<input required value={value.address} onChange={field("address")}/></label>
      <label className="admin-field">Ciudad<input required value={value.city} onChange={field("city")}/></label>
    </div>
    <div className="billing-form-actions">
      <button className="button button-dark" disabled={pending}>{pending ? "Guardando…" : "Guardar datos de facturación"}</button>
      {complete && <button type="button" className="button button-outline" onClick={() => { setValue(initial); setOpen(false); }}>Cancelar</button>}
    </div>
  </form>;
}
