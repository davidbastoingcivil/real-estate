"use client";
import { useState, useTransition } from "react";
import { markInvoiceIssued } from "./actions";

export type InvoiceRow = {
  id: number; created_at: string; amount_cop: number; subtotal_cop: number | null; vat_cop: number | null;
  invoice_status: "pending" | "issued"; invoice_number: string | null; external_id: string;
  buyer: { organization?: string; legal_name?: string | null; tax_id_type?: string | null; tax_id?: string | null; email?: string | null; address?: string | null; city?: string | null; plan?: string; outcome?: string } | null;
};
const cop = (value: number | null) => value === null ? "—" : `$ ${Number(value).toLocaleString("es-CO")}`;

function IssueForm({ id }: { id: number }) {
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <form className="invoice-issue" onSubmit={event => { event.preventDefault(); start(async () => { const result = await markInvoiceIssued(id, number); setError(result.success ? "" : result.error); }); }}>
    <input required value={number} onChange={event => setNumber(event.target.value)} placeholder="N.º de factura (ej. FE-12)" aria-label="Número de factura"/>
    <button className="button button-dark" disabled={pending}>{pending ? "…" : "Marcar emitida"}</button>
    {error && <small className="admin-error">{error}</small>}
  </form>;
}

/** Approved payments that need an electronic invoice (issued in the DIAN portal or billing software). */
export default function PendingInvoices({ rows }: { rows: InvoiceRow[] }) {
  const pending = rows.filter(row => row.invoice_status === "pending");
  return <section className="admin-form-card super-invoices">
    <h2>Facturación electrónica <small>{pending.length} por emitir</small></h2>
    <p className="plan-note">Cada pago aprobado aparece aquí con los datos del comprador. Emite la factura en el portal de la DIAN (o en tu software de facturación) y registra el número.</p>
    {rows.length === 0 ? <p>Aún no hay pagos aprobados.</p> : <div className="invoice-table" role="table">
      {rows.map(row => <div key={row.id} className={`invoice-row ${row.invoice_status}`} role="row">
        <div><b>{row.buyer?.legal_name || row.buyer?.organization || "Sin datos de facturación"}</b>
          <span>{row.buyer?.tax_id ? `${row.buyer.tax_id_type} ${row.buyer.tax_id}` : "⚠ Falta identificación"} · {row.buyer?.email ?? "sin correo"}</span>
          <span>{[row.buyer?.address, row.buyer?.city].filter(Boolean).join(", ") || "sin dirección"}</span></div>
        <div><span>Plan {row.buyer?.plan ?? "—"}{row.buyer?.outcome && row.buyer.outcome !== "applied" ? ` · revisar: ${row.buyer.outcome}` : ""}</span>
          <span>Base {cop(row.subtotal_cop)} + IVA {cop(row.vat_cop)} = <b>{cop(row.amount_cop)}</b></span>
          <small>{new Date(row.created_at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" })} · Wompi {row.external_id}</small></div>
        <div>{row.invoice_status === "issued" ? <span className="invoice-issued">Emitida: {row.invoice_number}</span> : <IssueForm id={row.id}/>}</div>
      </div>)}
    </div>}
  </section>;
}
