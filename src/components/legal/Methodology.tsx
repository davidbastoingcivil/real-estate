"use client";
import Link from "next/link";
import { LEGAL_VERSION_LABEL } from "@/lib/legal";
import { LegalShell } from "./LegalShell";

/** Public explanation of how the report and the reference value are produced (mirrors src/lib/avm/valuationEngine.ts). */
export default function Methodology() {
  return <LegalShell eyebrow="TRANSPARENCIA" title="Metodología del informe técnico y financiero" version={LEGAL_VERSION_LABEL}>
    <p>El informe reúne en un solo documento los datos oficiales del predio, su entorno, una estimación de valor de referencia y escenarios de financiación. Esta página explica de dónde sale cada dato y qué límites tiene, para que lo uses como apoyo a tu decisión y no como un certificado.</p>

    <div className="legal-callout"><b>El valor estimado no es un avalúo.</b> En Colombia, los avalúos solo pueden hacerlos avaluadores inscritos en el Registro Abierto de Avaluadores (RAA, Ley 1673 de 2013). Si vas a pedir un crédito, a hacer una sucesión o a un proceso judicial, necesitas un avalúo comercial hecho por un avaluador inscrito.</div>

    <h2>1. Datos oficiales del predio</h2>
    <ul>
      <li><b>Catastro:</b> número predial, áreas, destino y avalúo catastral. Se consultan en el IGAC o en el catastro descentralizado correspondiente (por ejemplo, Catastro Bogotá) cuando el inmueble se registra o se sincroniza, no cada vez que se genera el informe. El informe muestra la <b>fecha de la consulta</b>.</li>
      <li><b>DANE:</b> información territorial del municipio y del sector.</li>
      <li><b>Norma urbana:</b> clasificación y tratamiento urbanístico según el plan de ordenamiento, cuando la fuente lo publica. Es orientativa: el uso permitido lo certifica la curaduría o la secretaría de planeación.</li>
      <li>El avalúo catastral es una base para impuestos (referencia fiscal) y normalmente es distinto del valor de mercado.</li>
    </ul>

    <h2>2. Entorno</h2>
    <p>Se cuentan los servicios cercanos (transporte, comercio, educación, salud y parques) con datos abiertos de OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL) y se ubican en un mapa satelital (Esri, Mapbox u OpenStreetMap, según disponibilidad). La cobertura de estos datos varía según la ciudad.</p>

    <h2>3. Valor de referencia (modelo comparativo)</h2>
    <ol>
      <li><b>Comparables:</b> se buscan inmuebles de la misma tipología con precio publicado, a menos de 1,5 km.</li>
      <li><b>Ajustes:</b> a cada comparable se le aplica
        <ul>
          <li>un factor de negociación de <b>0,93</b> (los precios publicados suelen cerrar por debajo);</li>
          <li>un ajuste por diferencia de área, limitado a ±15 %.</li>
        </ul>
      </li>
      <li><b>Ponderación:</b> pesan más los comparables más parecidos y más cercanos.</li>
      <li><b>Ajuste territorial:</b> según los indicadores de accesibilidad, comercio, infraestructura y riesgo del entorno, con un máximo de ±5 %.</li>
      <li><b>Rango:</b> se presenta el rango entre el percentil 25 y el 75 de los comparables ajustados, junto con un indicador de confianza que depende del número de comparables: con menos de 3, la confianza es baja.</li>
      <li><b>Arriendo estimado:</b> el 0,55 % mensual del valor estimado, como referencia de rentabilidad bruta.</li>
    </ol>
    <p><b>Lo que el modelo no considera:</b> estado de conservación, antigüedad, acabados, estrato, parqueaderos, depósitos, valor de administración ni situación jurídica. Los comparables son precios <b>publicados</b>, no precios de venta registrados.</p>

    <h2>4. Escenarios financieros</h2>
    <p>La cuota se calcula con el sistema de cuota fija (francés) usando la tasa efectiva anual, el plazo y la cuota inicial elegidos. No incluye seguros, estudio de crédito, gastos notariales ni impuestos. Son simulaciones, no ofertas de crédito.</p>

    <h2>5. Qué más verificar antes de comprar</h2>
    <ul>
      <li>Certificado de tradición y libertad reciente y estudio de títulos.</li>
      <li>Paz y salvo de impuesto predial, valorización y administración.</li>
      <li>Concepto de uso del suelo, si vas a darle un uso distinto al residencial.</li>
      <li>Inspección física del inmueble y, si aplica, un avalúo comercial hecho por un avaluador inscrito en el RAA.</li>
    </ul>
    <p className="legal-related">Más detalles en los <Link href="/terminos">términos y condiciones</Link> y en la <Link href="/privacidad">política de datos</Link>.</p>
  </LegalShell>;
}
