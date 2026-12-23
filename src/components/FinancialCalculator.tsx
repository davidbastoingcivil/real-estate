"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { Calculator, Download, LoaderCircle, TrendingUp, X } from "lucide-react";
import MoneyInput from "@/components/MoneyInput";
import { createLead } from "@/app/propiedades/actions";

const MIN_YEARS = 5;
const MAX_YEARS = 30;
const clampYears = (value: number) => Math.min(MAX_YEARS, Math.max(MIN_YEARS, Math.round(value)));

const cop = (amount: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0);

export default function FinancialCalculator({ precioTotal, propertyId, propertySlug, propertyName }: { precioTotal: number; propertyId?: number; propertySlug: string; propertyName: string }) {
  const [downPaymentPercent, setDownPaymentPercent] = useState(30);
  const [effectiveAnnualRate, setEffectiveAnnualRate] = useState(12);
  const [years, setYears] = useState(15);
  const [yearsText, setYearsText] = useState("15");
  const [investment, setInvestment] = useState(false);
  const [monthlyRent, setMonthlyRent] = useState(0);
  const [showDossier, setShowDossier] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientWhatsApp, setClientWhatsApp] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [contactMe, setContactMe] = useState(false); // opt-in: a pre-checked box is not valid consent
  const [dossierBusy, setDossierBusy] = useState(false);
  const [dossierMessage, setDossierMessage] = useState("");
  const calculations = useMemo(() => {
    const initialPayment = precioTotal * downPaymentPercent / 100;
    const principal = Math.max(0, precioTotal - initialPayment);
    const months = years * 12;
    const monthlyRate = Math.pow(1 + effectiveAnnualRate / 100, 1 / 12) - 1;
    const monthlyPayment = monthlyRate === 0 ? principal / months : principal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -months));
    const grossYield = precioTotal > 0 ? monthlyRent * 12 / precioTotal * 100 : 0;
    return { initialPayment, principal, monthlyRate, monthlyPayment, grossYield, cashFlow: monthlyRent - monthlyPayment };
  }, [precioTotal, downPaymentPercent, effectiveAnnualRate, years, monthlyRent]);

  async function downloadDossier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDossierBusy(true);
    setDossierMessage("");
    try {
      if (!propertyId) throw new Error("Este informe requiere que el inmueble esté guardado en el catálogo para consultar sus datos reales.");
      const response = await fetch("/api/avm/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName,
          clientWhatsApp,
          consentAccepted,
          propertyId,
          financialSimulation: {
            valorInmueble: precioTotal,
            porcentajeCuotaInicial: downPaymentPercent,
            valorCuotaInicial: calculations.initialPayment,
            capitalFinanciado: calculations.principal,
            tasaEfectivaAnual: effectiveAnnualRate,
            plazoAnos: years,
            cuotaMensualEstimada: calculations.monthlyPayment,
            arriendoEstimado: investment ? monthlyRent : 0,
            rentabilidadBrutaAnual: investment ? calculations.grossYield : 0,
            flujoCajaMensual: investment ? calculations.cashFlow : -calculations.monthlyPayment,
          },
        }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(failure?.error || "No pudimos crear el PDF. Inténtalo otra vez.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Informe-Tecnico-Inversion-${propertySlug}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      let contactNote = "";
      if (contactMe) {
        // Separate, explicit authorization: only then the request reaches the agency's inbox.
        const lead = await createLead({
          name: clientName,
          phone_number: clientWhatsApp,
          interested_property_id: propertyId,
          lead_type: "property_inquiry",
          consent_accepted: true,
          details: `Descargó el informe técnico y financiero. Escenario: cuota inicial ${downPaymentPercent}% (${cop(calculations.initialPayment)}), plazo ${years} años, tasa ${effectiveAnnualRate.toFixed(2)}% E.A., cuota estimada ${cop(calculations.monthlyPayment)}${investment ? `, arriendo estimado ${cop(monthlyRent)}` : ""}.`,
        });
        contactNote = lead.success ? " Un asesor te escribirá por WhatsApp." : "";
      }
      setDossierMessage(`Tu dossier personalizado se descargó.${contactNote}`);
    } catch (error) {
      setDossierMessage(error instanceof Error ? error.message : "No pudimos crear el PDF. Inténtalo otra vez.");
    } finally {
      setDossierBusy(false);
    }
  }

  return <section className="financial-calculator" aria-labelledby="calculator-title">
    <div className="eyebrow"><span/> NÚMEROS CLAROS</div><h2 id="calculator-title"><Calculator size={20}/> Calcula tu inversión</h2>
    <p className="financial-intro">Una simulación para explorar escenarios de financiación; no es una oferta ni una aprobación de crédito. La tasa, los seguros y las condiciones finales los define la entidad financiera. <Link href="/metodologia" target="_blank">Cómo se calcula</Link>.</p>
    <div className="financial-controls">
      <label className="financial-range"><span>Cuota inicial <b>{downPaymentPercent}%</b></span><input type="range" min="10" max="70" step="5" value={downPaymentPercent} onChange={e => setDownPaymentPercent(Number(e.target.value))}/></label>
      <label className="financial-range"><span>Tasa efectiva anual <b>{effectiveAnnualRate.toFixed(1)}%</b></span><input type="range" min="4" max="24" step="0.25" value={effectiveAnnualRate} onChange={e => setEffectiveAnnualRate(Number(e.target.value))}/></label>
      <div className="financial-range financial-term">
        <label htmlFor="financial-term-range"><span>Plazo del crédito <b>{years} {years === 1 ? "año" : "años"}</b></span></label>
        <input id="financial-term-range" type="range" min={MIN_YEARS} max={MAX_YEARS} step="1" value={years} onChange={e => { const value = Number(e.target.value); setYears(value); setYearsText(String(value)); }} aria-label="Plazo del crédito en años"/>
        <div className="financial-term-edit">
          <label>Escribe el plazo<input type="text" inputMode="numeric" value={yearsText} aria-label={`Plazo en años, de ${MIN_YEARS} a ${MAX_YEARS}`}
            onChange={e => { const text = e.target.value.replace(/\D/g, "").slice(0, 2); setYearsText(text); if (text) setYears(clampYears(Number(text))); }}
            onBlur={() => setYearsText(String(years))}/><span>años</span></label>
          <div className="financial-term-chips" role="group" aria-label="Plazos frecuentes">{[5, 10, 15, 20, 25, 30].map(term => <button key={term} type="button" className={term === years ? "active" : ""} onClick={() => { setYears(term); setYearsText(String(term)); }}>{term}</button>)}</div>
        </div>
        <small>Entre {MIN_YEARS} y {MAX_YEARS} años. Puedes escribir plazos como 8 o 12.</small>
      </div>
    </div>
    <div className="financial-primary-result"><span>Cuota mensual estimada</span><b>{cop(calculations.monthlyPayment)}</b><small>Tasa aproximada mes vencido: {(calculations.monthlyRate * 100).toFixed(2)}%</small></div>
    <div className="financial-metrics"><div><span>Cuota inicial</span><b>{cop(calculations.initialPayment)}</b></div><div><span>Capital financiado</span><b>{cop(calculations.principal)}</b></div></div>
    <button className={`financial-investment-toggle ${investment ? "active" : ""}`} type="button" role="switch" aria-checked={investment} onClick={() => setInvestment(value => !value)}><TrendingUp size={17}/> Analizar como inversión <span>{investment ? "Sí" : "No"}</span></button>
    {investment && <div className="financial-investment-panel"><label>Arriendo mensual estimado (COP)<MoneyInput value={monthlyRent} onValueChange={value => setMonthlyRent(value ?? 0)} placeholder="Ej. 1.750.000"/></label><div className="financial-metrics"><div><span>Rentabilidad bruta anual</span><b>{calculations.grossYield.toFixed(2)}%</b></div><div><span>Flujo mensual estimado</span><b className={calculations.cashFlow < 0 ? "negative" : "positive"}>{cop(calculations.cashFlow)}</b></div></div><small>El flujo resta la cuota de crédito al arriendo estimado; no incluye administración, impuestos, vacancia ni mantenimiento.</small></div>}
    <button type="button" className="financial-dossier-button" onClick={() => { setShowDossier(true); setDossierMessage(""); }}><Download size={16}/> Generar informe técnico y financiero (PDF)</button>
    {showDossier && <div className="dossier-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!dossierBusy)setShowDossier(false);}}><section className="dossier-modal" role="dialog" aria-modal="true" aria-labelledby="dossier-modal-title"><button className="dossier-modal-close" type="button" onClick={()=>setShowDossier(false)} aria-label="Cerrar" disabled={dossierBusy}><X size={18}/></button><div className="eyebrow"><span/> INFORME DE {propertyName.toUpperCase()}</div><h3 id="dossier-modal-title">¿A nombre de quién preparamos el informe?</h3><p>Consulta datos del inmueble y añade el escenario financiero actual. Los datos de contacto solo se usan para personalizar el PDF.</p><form onSubmit={downloadDossier}><label>Nombre completo<input autoComplete="name" required minLength={2} maxLength={100} value={clientName} onChange={event=>setClientName(event.target.value)} placeholder="Tu nombre"/></label><label>WhatsApp<input autoComplete="tel" type="tel" required minLength={7} maxLength={24} value={clientWhatsApp} onChange={event=>setClientWhatsApp(event.target.value)} placeholder="+57 300 000 0000"/></label><label className="dossier-consent"><input type="checkbox" checked={consentAccepted} onChange={event=>setConsentAccepted(event.target.checked)} required/><span>Acepto usar estos datos para personalizar y descargar este informe. No se guardan ni se usan para enviar mensajes (<Link href="/privacidad" target="_blank">política de datos</Link>). Entiendo que el valor estimado es una referencia y <Link href="/metodologia" target="_blank">no un avalúo</Link>.</span></label><label className="dossier-consent"><input type="checkbox" checked={contactMe} onChange={event=>setContactMe(event.target.checked)}/><span>Quiero que un asesor me contacte por WhatsApp sobre este inmueble (opcional). Solo en ese caso guardamos mi nombre, mi número y el escenario simulado.</span></label><button className="financial-dossier-button" type="submit" disabled={dossierBusy||!consentAccepted}>{dossierBusy?<LoaderCircle className="spin" size={16}/>:<Download size={16}/>} {dossierBusy?"Preparando PDF…":"Preparar y descargar informe"}</button>{dossierMessage&&<p className="dossier-feedback" role="status">{dossierMessage}</p>}</form></section></div>}
  </section>;
}
