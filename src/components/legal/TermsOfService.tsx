"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePropertyApp } from "@/components/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { LEGAL_VERSION_LABEL } from "@/lib/legal";
import { usePlatformLegal } from "./usePlatformLegal";
import { LegalShell, Responsible } from "./LegalShell";

type PlanRow = { code: string; name: string; price_cop: number; vat_rate: number };
const cop = (value: number) => `$ ${Math.round(value).toLocaleString("es-CO")}`;

/** Términos del sitio (visitantes) y condiciones de la plataforma (inmobiliarias). */
export default function TermsOfService() {
  const { settings } = usePropertyApp();
  const platform = usePlatformLegal();
  const [plans, setPlans] = useState<PlanRow[]>([]);
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    void supabase.from("plans").select("code,name,price_cop,vat_rate").gt("price_cop", 0).order("sort_order")
      .then(({ data }: { data: PlanRow[] | null }) => setPlans(data ?? []));
  }, []);

  return <LegalShell eyebrow="CONDICIONES DE USO" title="Términos y condiciones" version={LEGAL_VERSION_LABEL}>
    <p>Estos términos regulan el uso de este sitio y, en la parte B, la contratación de la plataforma por parte de inmobiliarias y asesores. Se rigen por las leyes de Colombia, en especial la Ley 1480 de 2011 (Estatuto del Consumidor) y la Ley 527 de 1999 (comercio electrónico).</p>

    <h2>A. Uso del sitio</h2>
    <h3>1. Quién publica este sitio</h3>
    <Responsible identity={settings} phone={settings.phone}/>

    <h3>2. Información de los inmuebles</h3>
    <p>Los inmuebles, fotos, precios y características los publica el anunciante a partir de la información que le entregan los propietarios. Esa información puede cambiar o contener errores. <b>Una publicación no es una oferta vinculante:</b> el precio, la disponibilidad y las condiciones se confirman con el asesor antes de cualquier negocio.</p>
    <p>Antes de entregar dinero (arras, separación o anticipos), verifica la identidad del propietario, el <b>certificado de tradición y libertad</b> reciente y el estado de impuestos y administración. Firma siempre un documento escrito.</p>

    <h3>3. Informe técnico y financiero y valor estimado</h3>
    <ul>
      <li>El valor estimado es una <b>referencia estadística automática</b> basada en inmuebles comparables publicados. <b>No es un avalúo:</b> en Colombia los avalúos solo pueden hacerlos avaluadores inscritos en el Registro Abierto de Avaluadores (Ley 1673 de 2013). Tampoco reemplaza una inspección física.</li>
      <li>Los datos oficiales (catastro IGAC o catastros descentralizados, DANE y norma urbana) se muestran con su fuente y la fecha de consulta. Pueden no estar actualizados y <b>no sustituyen</b> el certificado catastral, el certificado de tradición y libertad, el estudio de títulos ni el concepto de uso del suelo que expide la autoridad competente.</li>
      <li>El análisis del entorno usa datos abiertos de OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL) e imágenes satelitales de terceros, con sus propias limitaciones de cobertura.</li>
      <li>La forma de calcularlo se explica en la <Link href="/metodologia">metodología del informe</Link>.</li>
    </ul>

    <h3>4. Calculadora financiera</h3>
    <p>La cuota mensual y la rentabilidad son <b>simulaciones</b> con la tasa, el plazo y la cuota inicial que elijas. <b>No son una oferta ni una aprobación de crédito.</b> Cada entidad financiera define su tasa, seguros, costos y aprobación.</p>

    <h3>5. Responsabilidad y uso adecuado</h3>
    <p>La información del sitio sirve para orientar tu búsqueda. Las decisiones de compra, venta, arriendo o inversión son tuyas y conviene tomarlas con las verificaciones del punto 2. No uses el sitio para extraer datos de forma masiva, suplantar a otras personas ni publicar información falsa.</p>

    <h3>6. Propiedad intelectual y datos personales</h3>
    <p>Los textos, el diseño, el software y las marcas pertenecen a sus titulares. Las fotos de los inmuebles pertenecen al anunciante o a quien este autorice. Tus datos se tratan según la <Link href="/privacidad">política de tratamiento de datos personales</Link>.</p>

    <h3>7. Peticiones, quejas y reclamos</h3>
    <p>Escribe al correo o al WhatsApp del responsable indicado arriba. Si no recibes respuesta satisfactoria, puedes acudir a la Superintendencia de Industria y Comercio.</p>

    <h2>B. Condiciones de la plataforma para inmobiliarias</h2>
    <h3>1. Proveedor</h3>
    {platform ? <Responsible identity={platform}/> : <p>Cargando datos del proveedor…</p>}

    <h3>2. Servicio</h3>
    <p>La plataforma es un software en la nube (SaaS) que permite a una inmobiliaria o a un asesor publicar su sitio, administrar inmuebles, asesores y solicitudes, y generar informes. Se contrata por suscripción mensual con los límites de su plan (inmuebles, usuarios, informes y consultas oficiales al mes).</p>

    <h3>3. Precios, prueba gratis y pago</h3>
    <ul>
      <li>Los planes nuevos incluyen <b>14 días de prueba sin costo</b> y sin tarjeta.</li>
      {plans.map(plan => <li key={plan.code}>Plan <b>{plan.name}</b>: {cop(plan.price_cop)} + IVA ({Math.round(plan.vat_rate * 100)} %) = <b>{cop(Math.round(plan.price_cop * (1 + plan.vat_rate)))}</b> al mes.</li>)}
      <li>El pago es mensual y anticipado, por Wompi (tarjeta, PSE, Nequi y otros medios). <b>No hay cobros automáticos:</b> cada periodo se paga desde el panel.</li>
      <li>Al pagar, el periodo se extiende un mes desde la fecha de vencimiento vigente, sin perder los días que te quedaban.</li>
      <li>Se emite <b>factura electrónica</b> a nombre de los datos de facturación que registres en «Equipo y plan».</li>
    </ul>

    <h3>4. Vencimiento, suspensión y cancelación</h3>
    <ul>
      <li>Si el periodo o la prueba vence sin pago, la cuenta queda en mora pero sigue funcionando. Tras <b>7 días</b> se suspende: el sitio público deja de mostrarse y el panel solo permite pagar. Al pagar se reactiva de inmediato.</li>
      <li>Puedes dejar de pagar en cualquier momento, sin penalidad. No hay reembolsos proporcionales del mes en curso.</li>
      <li><b>Retracto</b> (art. 47, Ley 1480 de 2011): si contratas como consumidor, puedes retractarte dentro de los 5 días hábiles siguientes al pago y se te devuelve el dinero, salvo que ya hayas empezado a usar las funciones del plan pagado con tu acuerdo. También puedes pedir la reversión del pago en los casos del art. 51.</li>
      <li>Al terminar, tienes 30 días para pedir la exportación de tus datos. Después se eliminan de forma definitiva, salvo lo que la ley obligue a conservar (por ejemplo, facturas).</li>
    </ul>

    <h3>5. Responsabilidades de la inmobiliaria</h3>
    <ul>
      <li>Publicar información veraz y contar con autorización del propietario para anunciar cada inmueble y usar sus fotos.</li>
      <li>Completar sus datos legales y su canal de atención en «Diseño del sitio», para que su política de datos y estos términos la identifiquen como responsable.</li>
      <li>No usar la plataforma para fines ilícitos, publicidad engañosa ni para contactar personas sin su autorización.</li>
    </ul>

    <h3>6. Datos personales: responsable y encargado</h3>
    <p>La inmobiliaria es la <b>responsable</b> de los datos de sus clientes y prospectos. El proveedor actúa como <b>encargado del tratamiento</b> (art. 25 del Decreto 1377 de 2013). Esto significa que el proveedor:</p>
    <ul>
      <li>trata esos datos solo para prestar el servicio y por instrucción de la inmobiliaria, nunca para fines propios;</li>
      <li>mantiene la confidencialidad y medidas de seguridad, como el aislamiento por inmobiliaria en la base de datos y el control de acceso por rol;</li>
      <li>avisa de incidentes de seguridad;</li>
      <li>devuelve o suprime los datos al terminar el servicio.</li>
    </ul>

    <h3>7. Disponibilidad y límites de responsabilidad</h3>
    <p>El servicio se presta con esfuerzos razonables de disponibilidad, pero sin un nivel de servicio garantizado en los planes Inicial y Profesional. Puede haber mantenimientos o fallas de proveedores externos (alojamiento, base de datos, fuentes oficiales y cartográficas). La responsabilidad total del proveedor se limita al valor pagado en los últimos 3 meses, salvo dolo o culpa grave. El proveedor no responde por decisiones comerciales tomadas con base en estimaciones o datos de terceros.</p>

    <h3>8. Cambios</h3>
    <p>Los cambios en precios o condiciones se avisan con al menos 15 días de anticipación y aplican desde el siguiente periodo pagado.</p>
  </LegalShell>;
}
