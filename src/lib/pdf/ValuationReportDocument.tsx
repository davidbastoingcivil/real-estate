import type { ReactNode } from "react";
import { Document, Image, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { layoutDescription, parsePesoAmount } from "@/lib/pdf/descriptionLayout";
import { formatDistance } from "@/lib/geo/poiCatalog";
import type { CadastralReportData } from "@/lib/pdf/types";

const forest = "#10251d";
const gold = "#c4a15b";
const ink = "#1f2933";
const muted = "#68737d";
const line = "#e2e6e4";
const pale = "#f5f6f4";
const cop = (value: number | null) => value === null ? "Sin dato" : `$ ${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(value)} COP`;
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha no disponible" : new Intl.DateTimeFormat("es-CO", { dateStyle: "long" }).format(date);
};
const areaLabel = (value: number | null) => value === null ? "Sin dato" : `${value.toLocaleString("es-CO")} m²`;

const styles = StyleSheet.create({
  coverHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  coverBrand: { flexDirection: "row", alignItems: "center", gap: 10 },
  coverBrandMark: { width: 38, height: 38, backgroundColor: gold, color: forest, justifyContent: "center", alignItems: "center", fontSize: 16, fontFamily: "Helvetica-Bold" },
  coverBrandName: { color: "#fff", fontSize: 14, fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  coverBrandSub: { color: gold, fontSize: 7, letterSpacing: 1.2, marginTop: 3 },
  coverBadge: { color: gold, fontSize: 7, letterSpacing: 1, borderWidth: 1, borderColor: gold, paddingVertical: 5, paddingHorizontal: 8 },
  coverIdentity: { backgroundColor: "#1a2027", borderWidth: 1, borderColor: "#303740", borderRadius: 4, padding: 13, flexDirection: "row", flexWrap: "wrap", marginTop: 18 },
  coverIdentityCell: { width: "50%", paddingVertical: 7, paddingRight: 8 },
  coverMetaLabel: { color: "#85909b", fontSize: 6.5, letterSpacing: 1, marginBottom: 5 },
  coverMetaValue: { color: "#f5f6f7", fontSize: 9, fontFamily: "Helvetica-Bold" },
  reportHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderBottomColor: gold, paddingBottom: 7, marginBottom: 13 },
  reportBrand: { flexDirection: "row", alignItems: "center", gap: 7 },
  reportBrandMark: { backgroundColor: forest, color: gold, padding: 5, fontSize: 11, fontFamily: "Helvetica-Bold" },
  reportBrandName: { color: forest, fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  reportBrandSub: { color: "#9a793d", fontSize: 6.5, letterSpacing: 0.8, marginTop: 2 },
  reportHeaderMeta: { color: muted, fontSize: 6.5, textAlign: "right" },
  reportHeroImage: { width: "100%", height: 122, objectFit: "cover", borderRadius: 4, marginBottom: 9 },
  reportHeroPlaceholder: { width: "100%", height: 122, backgroundColor: forest, borderRadius: 4, padding: 18, justifyContent: "flex-end", gap: 6, marginBottom: 9 },
  reportMetrics: { flexDirection: "row", gap: 6, marginBottom: 13 },
  reportMetric: { width: "24%", backgroundColor: pale, borderTopWidth: 2, borderTopColor: gold, padding: 8 },
  reportMetricLabel: { color: muted, fontSize: 5.5, letterSpacing: 0.5, marginBottom: 5 },
  reportMetricValue: { color: forest, fontSize: 9, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  reportMetricNote: { color: "#39714f", fontSize: 6 },
  reportSectionTitle: { color: forest, fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 0.6, borderBottomWidth: 1, borderBottomColor: line, paddingBottom: 5, marginTop: 5, marginBottom: 7 },
  financeSectionTitle: { color: "#f0d58d", fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 0.6, borderBottomWidth: 1, borderBottomColor: "#465348", paddingBottom: 5, marginTop: 5, marginBottom: 7 },
  reportGallery: { flexDirection: "row", gap: 6, marginBottom: 8 },
  reportGalleryImage: { width: "32%", height: 55, objectFit: "cover", borderRadius: 3 },
  reportTable: { marginBottom: 8 },
  reportTableHead: { backgroundColor: "#eef1f3", borderBottomColor: "#cbd2d8", paddingVertical: 6 },
  reportRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e8ebed", paddingVertical: 4.5, paddingHorizontal: 5 },
  reportCell: { width: "34%", color: ink, fontSize: 7, lineHeight: 1.25, paddingRight: 5 },
  reportLabel: { width: "29%", fontFamily: "Helvetica-Bold" },
  reportDetail: { color: muted },
  reportMap: { width: "100%", height: 165, objectFit: "cover", marginBottom: 3, borderRadius: 4 },
  reportMapCaption: { fontSize: 6, color: "#7b8580", marginBottom: 9 },
  reportMapPlaceholder: { backgroundColor: pale, borderWidth: 1, borderColor: line, alignItems: "center", justifyContent: "center", color: muted, fontSize: 8 },
  reportContact: { backgroundColor: forest, padding: 9, marginTop: 7 },
  reportContactTitle: { color: gold, fontSize: 7, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  reportContactText: { color: "#fff", fontSize: 7 },  cover: { backgroundColor: forest, paddingTop: 54, paddingHorizontal: 48, paddingBottom: 54, color: "#fff", fontFamily: "Helvetica" },
  page: { paddingTop: 42, paddingHorizontal: 46, paddingBottom: 54, fontFamily: "Helvetica", color: ink, fontSize: 9 },
  brand: { color: gold, fontSize: 12, letterSpacing: 2, marginBottom: 8 },
  brandSub: { color: "#c6d0cb", fontSize: 7, letterSpacing: 2, marginBottom: 44 },
  coverImage: { width: "100%", height: 125, objectFit: "cover", marginBottom: 14, borderRadius: 4 },
  coverPlaceholder: { height: 90, marginBottom: 14, borderRadius: 4, backgroundColor: "#1a3429", justifyContent: "center", alignItems: "center" },
  coverPlaceholderText: { color: gold, fontSize: 8, letterSpacing: 1.2 },
  eyebrow: { color: gold, fontSize: 8, letterSpacing: 1.7, marginBottom: 10 },
  coverTitle: { fontSize: 25, lineHeight: 1.2, marginBottom: 10 },
  coverAddress: { color: "#c6d0cb", lineHeight: 1.5, fontSize: 10, marginBottom: 14 },
  coverRule: { borderBottomWidth: 1, borderBottomColor: gold, width: 55, marginVertical: 13 },
  heroTitle: { color: "#fff", fontSize: 13, letterSpacing: 0.7, marginBottom: 12 },
  heroGrid: { flexDirection: "row", gap: 10 },
  heroMetric: { flexGrow: 1, backgroundColor: "#1a3429", padding: 12, borderRadius: 4 },
  heroLabel: { color: "#c6d0cb", fontSize: 6.5, letterSpacing: 0.6, marginBottom: 6 },
  heroValue: { color: "#fff", fontSize: 10 },
  coverMeta: { color: "#c6d0cb", fontSize: 7, lineHeight: 1.5, marginTop: 26 },
  heading: { fontSize: 19, color: forest, marginBottom: 6 },
  intro: { color: muted, fontSize: 9, lineHeight: 1.5, marginBottom: 20 },
  section: { marginBottom: 18 },
  sectionTitle: { color: forest, fontSize: 10, letterSpacing: 0.7, marginBottom: 9 },
  facts: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderTopColor: line },
  fact: { width: "50%", paddingVertical: 9, paddingRight: 10, borderBottomWidth: 1, borderBottomColor: line },
  factLabel: { color: muted, fontSize: 7, marginBottom: 4 },
  factValue: { color: ink, fontSize: 9 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { width: "31%", backgroundColor: forest, padding: 12, borderRadius: 4 },
  metricLabel: { color: "#c6d0cb", fontSize: 6.5, marginBottom: 6 },
  metricValue: { color: "#fff", fontSize: 9 },
  callout: { backgroundColor: pale, borderLeftWidth: 3, borderLeftColor: gold, padding: 8, marginVertical: 5 },
  calloutText: { color: ink, fontSize: 8, lineHeight: 1.5 },
  map: { width: "100%", height: 150, objectFit: "cover", borderRadius: 5 },
  mapPlaceholder: { height: 150, backgroundColor: pale, borderRadius: 5, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: line },
  mapPlaceholderText: { color: muted, fontSize: 10 },
  mapCaption: { color: muted, fontSize: 6.5, marginTop: 5, marginBottom: 14 },
  sourceNote: { fontSize: 7, color: muted, lineHeight: 1.45, marginTop: 4 },
  bullet: { fontSize: 8, lineHeight: 1.5, color: ink, marginBottom: 6 },
  legal: { fontSize: 8, lineHeight: 1.55, color: muted, marginBottom: 8 },
  footer: { position: "absolute", bottom: 25, left: 46, right: 46, borderTopWidth: 1, borderTopColor: line, paddingTop: 8, flexDirection: "row", justifyContent: "space-between", color: muted, fontSize: 7 },
  coverFooter: { position: "absolute", bottom: 25, left: 48, right: 48, borderTopWidth: 1, borderTopColor: gold, paddingTop: 8, flexDirection: "row", justifyContent: "space-between", color: "#c6d0cb", fontSize: 7 },
  finance: { backgroundColor: forest, paddingTop: 42, paddingHorizontal: 42, paddingBottom: 50, fontFamily: "Helvetica", color: "#fff" },
  financeTableRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#39483d", paddingVertical: 5, paddingHorizontal: 5 },
  financeTableCell: { width: "34%", color: "#f3f4f1", fontSize: 6.3, lineHeight: 1.2, paddingRight: 5, flexShrink: 1 },
  financeTableLabel: { width: "29%", color: "#efd38e", fontFamily: "Helvetica-Bold" },
  financeTableDetail: { color: "#b8c2ba" },
  financeTableHead: { backgroundColor: "#24372c", borderBottomColor: gold },
  financeReportHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderBottomColor: gold, paddingBottom: 7, marginBottom: 13 },
  financeBrandMark: { backgroundColor: gold, color: forest, padding: 5, fontSize: 11, fontFamily: "Helvetica-Bold" },
  financeBrandName: { color: "#fff", fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  financeBrandSub: { color: "#e2c77f", fontSize: 6.5, letterSpacing: 0.8, marginTop: 2 },
  financeHeaderMeta: { color: "#c6d0cb", fontSize: 6.5, textAlign: "right" },
  financeTitle: { fontSize: 24, marginBottom: 8, color: "#fff" },
  financeIntro: { fontSize: 8, color: "#c6d0cb", lineHeight: 1.5, marginBottom: 20 },
  financeHero: { backgroundColor: "#1a3429", borderLeftWidth: 3, borderLeftColor: gold, padding: 15, marginBottom: 14 },
  financeLabel: { color: gold, fontSize: 7, letterSpacing: 1.2, marginBottom: 6 },
  financeValue: { color: "#f2d18c", fontSize: 23, marginBottom: 5 },
  financeSmall: { color: "#c6d0cb", fontSize: 7, lineHeight: 1.5 },
  financeTable: { borderWidth: 1, borderColor: "#465348", marginBottom: 15 },
  financeRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 11, borderBottomWidth: 1, borderBottomColor: "#39483d" },
  financeRowLast: { borderBottomWidth: 0 },
  financeRowLabel: { color: "#c6cec6", fontSize: 8 },
  financeRowValue: { color: "#fff", fontSize: 8, fontFamily: "Helvetica-Bold" },
  financeNote: { color: "#9ca79d", fontSize: 7, lineHeight: 1.5, marginBottom: 12 },
  financeFooter: { position: "absolute", bottom: 23, left: 45, right: 45, borderTopWidth: 1, borderTopColor: "#465348", paddingTop: 8, flexDirection: "row", justifyContent: "space-between", color: "#aeb8b0", fontSize: 6.5 },
  cta: { backgroundColor: forest, borderWidth: 1, borderColor: gold, padding: 14, marginTop: 13, marginBottom: 14 },
  ctaTitle: { color: gold, fontSize: 7, letterSpacing: 1.4, marginBottom: 6 },
  ctaText: { color: "#fff", fontSize: 13, marginBottom: 6 },
  ctaLink: { color: "#e4e8e1", fontSize: 8, marginBottom: 3 },
});

function Footer({ data, darkMode = false }: { data: CadastralReportData; darkMode?: boolean }) {
  return <View style={darkMode ? styles.financeFooter : styles.footer} fixed>
    <Text>{data.brand.name.toUpperCase()} · Informe predial orientativo</Text>
    <Text render={({ pageNumber, totalPages }) => `${data.metadata.reportId} · Página ${pageNumber} de ${totalPages}`}/>
  </View>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return <View style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.factValue}>{value}</Text></View>;
}

function OfficialCadastralSpecs({ data }: { data: CadastralReportData }) {
  const official = data.officialData;
  return <>
    <View style={styles.metrics}>
      <View style={styles.metric}><Text style={styles.metricLabel}>AVALÚO CATASTRAL IGAC</Text><Text style={styles.metricValue}>{cop(official.cadastralAppraisal)}</Text></View>
      <View style={styles.metric}><Text style={styles.metricLabel}>ÁREA DE TERRENO OFICIAL</Text><Text style={styles.metricValue}>{areaLabel(official.officialLotArea)}</Text></View>
      <View style={styles.metric}><Text style={styles.metricLabel}>ÁREA CONSTRUIDA OFICIAL</Text><Text style={styles.metricValue}>{areaLabel(official.officialBuiltArea)}</Text></View>
    </View>
    <View style={styles.facts}>
      <Fact label="NÚMERO PREDIAL REPORTADO POR IGAC" value={official.cadastralNumber || "No disponible"}/>
      <Fact label="DESTINACIÓN ECONÓMICA" value={official.economicDestination || "No disponible"}/>
      <Fact label="ESTRATO INDIVIDUAL DEL INMUEBLE" value={official.stratum}/>
      <Fact label="MUNICIPIO / CÓDIGO DIVIPOLA" value={`${official.municipality || "No disponible"}${official.municipalityCode ? ` · ${official.municipalityCode}` : ""}`}/>
    </View>
  </>;
}

function NormativeAndSpatialAnalysis({ data }: { data: CadastralReportData }) {
  const { potNormative, poiCounts } = data.geoSpatialContext;
  return <>
    <View wrap={false}>
      {data.subjectProperty.staticMapBase64
        ? <Image src={data.subjectProperty.staticMapBase64} style={styles.map}/>
        : <View style={styles.mapPlaceholder}><Text style={styles.mapPlaceholderText}>Mapa no disponible</Text></View>}
      <Text style={styles.mapCaption}>Radio de análisis: {data.geoSpatialContext.poiSearchRadiusUsed.toLocaleString("es-CO")} m · Inmueble en dorado · POI cercanos en azul · © Mapbox · © OpenStreetMap.</Text>
    </View>
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>NORMA URBANA · POT</Text>
      <View style={styles.facts}>
        <Fact label="USO DEL SUELO POT" value={potNormative.landUse}/>
        <Fact label="ALTURA MÁXIMA" value={potNormative.maxHeight}/>
        <Fact label="TRATAMIENTO URBANÍSTICO" value={potNormative.treatment}/>
        <Fact label="USO / DESTINO ECONÓMICO CATASTRAL IGAC" value={data.officialData.economicDestination || "No disponible"}/>
      </View>
      <Text style={styles.sourceNote}>La destinación económica catastral no reemplaza la norma urbanística. No se encontró un resultado POT verificable por punto en la consulta documentada; para confirmar edificabilidad se requiere el instrumento y certificado de la autoridad municipal.</Text>
    </View>
    <View style={styles.section}>
        <Text style={styles.sectionTitle}>PUNTOS DE INTERÉS · RADIO DE {data.geoSpatialContext.poiSearchRadiusUsed.toLocaleString("es-CO")} M</Text>
      <View style={styles.facts}>
        <Fact label="TRANSPORTE" value={data.geoSpatialContext.poiAvailable ? String(poiCounts.transport) : "Sin dato municipal"}/>
        <Fact label="EDUCACIÓN" value={data.geoSpatialContext.poiAvailable ? String(poiCounts.education) : "Sin dato municipal"}/>
        <Fact label="COMERCIO" value={data.geoSpatialContext.poiAvailable ? String(poiCounts.commercial) : "Sin dato municipal"}/>
        <Fact label="SALUD" value={data.geoSpatialContext.poiAvailable ? String(poiCounts.health) : "Sin dato municipal"}/>
        <Fact label="PARQUES Y RECREACIÓN" value={data.geoSpatialContext.poiAvailable ? String(poiCounts.parks) : "Sin dato municipal"}/>
      </View>
      <Text style={styles.sourceNote}>Fuente: {data.geoSpatialContext.poiSource}. Se lee la última consulta guardada en la caché territorial del inmueble. Los datos de OpenStreetMap pueden estar incompletos y se distribuyen bajo ODbL.{data.geoSpatialContext.poiFetchedAt ? ` Consulta: ${dateLabel(data.geoSpatialContext.poiFetchedAt)}.` : ""}</Text>
    </View>
  </>;
}

function stratumSummary(distribution: Record<string, number>) {
  const total = Object.values(distribution).reduce((sum, value) => sum + value, 0);
  if (!total) return "Sin dato";
  return ["e1", "e2", "e3", "e4", "e5", "e6"].map(key => `E${key.slice(1)} ${Math.round((distribution[key] || 0) / total * 100)}%`).join(" · ");
}

function BogotaCadastrePage({ data }: { data: CadastralReportData }) {
  const bogota = data.officialData.bogota;
  if (!bogota) return null;
  const area = (value: number | null) => value === null ? "Sin dato" : `${value.toLocaleString("es-CO", { maximumFractionDigits: 2 })} m²`;
  const quality = Object.entries(bogota.qualification);
  return <ReportPage data={data} section="CATASTRO DISTRITAL DE BOGOTÁ (UAECD)">
    <Text style={styles.reportSectionTitle}>01B · FICHA PREDIAL CATASTRO BOGOTÁ</Text>
    <View style={styles.reportTable}>
      <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>IDENTIFICACIÓN</Text><Text style={styles.reportCell}>VALOR</Text><Text style={styles.reportCell}>DETALLE</Text></View>
      <ReportTableRow label="CHIP" value={bogota.chip || "Sin dato"} detail="Código homologado de identificación predial"/>
      <ReportTableRow label="Cédula catastral" value={bogota.cadastralId || "Sin dato"} detail="Identificador catastral distrital"/>
      <ReportTableRow label="Número Predial Nacional" value={bogota.nationalCadastralNumber || "Sin dato"} detail="30 dígitos · prefijo 11001"/>
      <ReportTableRow label="Dirección oficial" value={bogota.officialAddress || "Sin dato"} detail={bogota.additionalAddress ? `Dirección adicional: ${bogota.additionalAddress}` : "Sin dirección adicional"}/>
      <ReportTableRow label="Barrio catastral" value={bogota.neighbourhood || "Sin dato"} detail={bogota.neighbourhoodCode ? `Código ${bogota.neighbourhoodCode}` : "Sin código"}/>
    </View>
    <View style={styles.reportTable}>
      <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>CARACTERÍSTICAS DEL PREDIO</Text><Text style={styles.reportCell}>VALOR</Text><Text style={styles.reportCell}>DETALLE</Text></View>
      <ReportTableRow label="Área de terreno" value={area(bogota.lotAreaM2)} detail="Catastro Bogotá"/>
      <ReportTableRow label="Área construida" value={area(bogota.builtAreaM2)} detail={`Ficha: ${area(data.subjectProperty.listedAreaM2)} declarada`}/>
      <ReportTableRow label="Tipo / clase de predio" value={bogota.parcelType || "Sin dato"} detail={bogota.parcelClass || "Sin clase"}/>
      <ReportTableRow label="Destino económico" value={bogota.economicDestination || "Sin dato"} detail={bogota.housingUse || "Sin dato de uso de vivienda"}/>
      <ReportTableRow label="Propiedad horizontal" value={bogota.horizontalProperty || "Sin dato"} detail="Régimen reportado por uso"/>
      {bogota.uses.length > 0 && <ReportTableRow label="Usos y áreas" value={`${bogota.uses.length} uso(s) registrados`} detail={bogota.uses.map(use => `${use.use}${use.areaM2 !== null ? ` (${area(use.areaM2)})` : ""}`).join(" | ")}/>}
    </View>
    <View style={styles.reportTable}>
      <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>CONSTRUCCIÓN Y VIGENCIAS</Text><Text style={styles.reportCell}>VALOR</Text><Text style={styles.reportCell}>DETALLE</Text></View>
      <ReportTableRow label="Vetustez / año de construcción" value={bogota.constructionYear ? `${bogota.constructionYear}` : bogota.ageYears !== null ? `${bogota.ageYears} años` : "Sin dato"} detail={bogota.constructionYear && bogota.ageYears !== null ? `${bogota.ageYears} años de antigüedad` : "Según Catastro Bogotá"}/>
      <ReportTableRow label="Vigencia de formación / actualización" value={`${bogota.formationYear ?? "s/d"} / ${bogota.updateYear ?? "s/d"}`} detail={bogota.incorporationDate ? `Incorporado al SIIC: ${bogota.incorporationDate}` : "Sin fecha de incorporación"}/>
      {(bogota.physicalHomogeneousZone || bogota.qualificationScore !== null) && <ReportTableRow label="Zona homogénea física / puntaje" value={`${bogota.physicalHomogeneousZone || "s/d"} / ${bogota.qualificationScore ?? "s/d"}`} detail="Calificación de la construcción"/>}
      {quality.length > 0 && <ReportTableRow label="Calificación (códigos)" value={quality.slice(0, 4).map(([key, value]) => `${key} ${value}`).join(" · ")} detail={quality.slice(4).map(([key, value]) => `${key} ${value}`).join(" · ") || "Estructura, acabados, baño y cocina"}/>}
    </View>
    <Text style={styles.sourceNote}>Fuente: archivo de Catastro Bogotá (UAECD / IDECA) cargado por el administrador. Se muestran los campos clave del predio; los códigos de calificación se reportan tal como los entrega la fuente. No reemplaza el certificado catastral ni el certificado de tradición y libertad.</Text>
  </ReportPage>;
}

const showcase = StyleSheet.create({
  hero: { width: "100%", height: 220, objectFit: "cover", borderRadius: 6 },
  heroPlaceholder: { width: "100%", height: 220, backgroundColor: forest, borderRadius: 6, padding: 22, justifyContent: "flex-end", gap: 6 },
  thumbs: { flexDirection: "row", gap: 6, marginTop: 6 },
  thumb: { flex: 1, height: 74, objectFit: "cover", borderRadius: 4 },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 14, gap: 16 },
  kicker: { color: gold, fontSize: 7, letterSpacing: 1.4, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  title: { color: forest, fontSize: 19, fontFamily: "Helvetica-Bold", lineHeight: 1.15 },
  address: { color: muted, fontSize: 8, marginTop: 4 },
  price: { color: forest, fontSize: 15, fontFamily: "Helvetica-Bold", textAlign: "right" },
  priceLabel: { color: muted, fontSize: 6.5, letterSpacing: 1, textAlign: "right", marginBottom: 2 },
  facts: { flexDirection: "row", marginTop: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: line },
  fact: { flex: 1, paddingVertical: 8, paddingHorizontal: 6, borderRightWidth: 1, borderRightColor: line },
  factLast: { borderRightWidth: 0 },
  factValue: { color: forest, fontSize: 11, fontFamily: "Helvetica-Bold" },
  factLabel: { color: muted, fontSize: 6.5, marginTop: 2, letterSpacing: 0.6 },
  headline: { color: forest, fontSize: 11.5, fontFamily: "Helvetica-Bold", letterSpacing: 0.4, marginTop: 14, marginBottom: 7, lineHeight: 1.3 },
  question: { backgroundColor: pale, borderLeftWidth: 3, borderLeftColor: gold, paddingVertical: 7, paddingHorizontal: 10, marginBottom: 8, color: forest, fontSize: 9, fontFamily: "Helvetica-Oblique" },
  paragraph: { color: ink, fontSize: 8.6, lineHeight: 1.55, marginBottom: 6 },
  featuresTitle: { color: forest, fontSize: 7.5, fontFamily: "Helvetica-Bold", letterSpacing: 1, marginTop: 6, marginBottom: 6 },
  features: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  feature: { width: "48.8%", flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: pale, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 8 },
  featureDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: gold },
  featureText: { color: ink, fontSize: 8, flex: 1 },
  adminFee: { color: muted, fontSize: 7.5, textAlign: "right", marginTop: 3 },
  pricePill: { marginTop: 10, alignSelf: "flex-start", backgroundColor: forest, color: "#fff", fontSize: 9, fontFamily: "Helvetica-Bold", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12 },
});

function priceLabelFor(data: CadastralReportData) {
  return data.subjectProperty.operation === "arriendo" ? "CANON MENSUAL" : "PRECIO DE OFERTA";
}

function PropertyShowcasePage({ data }: { data: CadastralReportData }) {
  const property = data.subjectProperty;
  const text = layoutDescription(property.description);
  const photos = property.galleryImagesBase64;
  const textPrice = parsePesoAmount(text.price);
  const priceDiffers = textPrice !== null && property.price > 0 && Math.abs(textPrice - property.price) / property.price > 0.005;
  const facts: Array<[string, string]> = [
    [property.listedAreaM2 ? `${property.listedAreaM2.toLocaleString("es-CO")} m²` : "s/d", "ÁREA"],
    [`${property.bedrooms}`, "HABITACIONES"],
    [`${property.bathrooms}`, "BAÑOS"],
    [`${property.garages}`, "PARQUEADEROS"],
    [property.stratum.replace("Estrato ", "") || "s/d", "ESTRATO"],
  ];
  return <ReportPage data={data} section="PRESENTACIÓN DEL INMUEBLE">
    <View wrap={false}>
      {property.mainImageBase64
        ? <Image src={property.mainImageBase64} style={showcase.hero}/>
        : <View style={showcase.heroPlaceholder}><Text style={{ color: "#e2c77f", fontSize: 7, letterSpacing: 1.2 }}>SIN FOTOGRAFÍA REGISTRADA DEL INMUEBLE</Text><Text style={{ color: "#fff", fontSize: 13 }}>{property.title}</Text></View>}
      {photos.length > 1 && <View style={showcase.thumbs}>{photos.slice(1, 5).map((photo, index) => <Image key={index} src={photo} style={showcase.thumb}/>)}</View>}
      <View style={showcase.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={showcase.kicker}>{property.type.toUpperCase()} · {property.operation === "arriendo" ? "EN ARRIENDO" : "EN VENTA"}</Text>
          <Text style={showcase.title}>{property.title}</Text>
          <Text style={showcase.address}>{property.address}</Text>
        </View>
        <View><Text style={showcase.priceLabel}>{priceLabelFor(data)}</Text><Text style={showcase.price}>{cop(property.price)}</Text>{text.adminFee && <Text style={showcase.adminFee}>Administración: {cop(parsePesoAmount(text.adminFee))} / mes</Text>}</View>
      </View>
      <View style={showcase.facts}>{facts.map(([value, label], index) => <View key={label} style={[showcase.fact, index === facts.length - 1 ? showcase.factLast : {}]}><Text style={showcase.factValue}>{value}</Text><Text style={showcase.factLabel}>{label}</Text></View>)}</View>
    </View>
    <View minPresenceAhead={60}>
      <Text style={showcase.headline}>{text.headline || "Sobre este inmueble"}</Text>
    </View>
    {text.questions.map((question, index) => <Text key={`q${index}`} style={showcase.question}>{question}</Text>)}
    {text.paragraphs.map((paragraph, index) => <Text key={`p${index}`} style={showcase.paragraph}>{paragraph}</Text>)}
    {text.features.length > 0 && <View wrap={false}>
      <Text style={showcase.featuresTitle}>LO QUE DESTACA</Text>
      <View style={showcase.features}>{text.features.slice(0, 14).map((feature, index) => <View key={`f${index}`} style={showcase.feature}><View style={showcase.featureDot}/><Text style={showcase.featureText}>{feature}</Text></View>)}</View>
    </View>}
    {!text.headline && !text.paragraphs.length && !text.features.length && <Text style={showcase.paragraph}>El inmueble aún no tiene una descripción comercial registrada.</Text>}
    {priceDiffers && <View style={[styles.callout, { marginTop: 10 }]} wrap={false}><Text style={styles.calloutText}>La descripción del anuncio menciona {cop(textPrice)}; este informe usa el precio registrado en el catálogo ({cop(property.price)}). Confirma el valor vigente antes de presentar una oferta.</Text></View>}
  </ReportPage>;
}

type Status = "ok" | "declared" | "pending";
const STATUS_LABEL: Record<Status, string> = { ok: "VERIFICADO", declared: "DECLARADO", pending: "PENDIENTE" };
const STATUS_COLOR: Record<Status, string> = { ok: "#187344", declared: "#8a6a2c", pending: "#b4561f" };

const decision = StyleSheet.create({
  title: { color: forest, fontSize: 20, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  lead: { color: muted, fontSize: 8.5, lineHeight: 1.5, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  card: { width: "32.4%", backgroundColor: pale, borderTopWidth: 2, borderTopColor: gold, padding: 9, minHeight: 58 },
  cardLabel: { color: muted, fontSize: 6.3, letterSpacing: 0.6, marginBottom: 5, fontFamily: "Helvetica-Bold" },
  cardValue: { color: forest, fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 3 },
  cardNote: { color: muted, fontSize: 6.8, lineHeight: 1.35 },
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: line, paddingVertical: 5.5, paddingHorizontal: 4 },
  rowHead: { backgroundColor: "#eef1f3" },
  item: { width: "30%", fontSize: 7.6, fontFamily: "Helvetica-Bold", color: ink, paddingRight: 6 },
  status: { width: "15%", fontSize: 6.5, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  action: { width: "55%", fontSize: 7.3, color: ink, lineHeight: 1.35 },
  headText: { fontSize: 6.5, color: muted, fontFamily: "Helvetica-Bold", letterSpacing: 0.6 },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  step: { width: "32.4%", borderLeftWidth: 2, borderLeftColor: gold, paddingLeft: 7, paddingVertical: 3, marginBottom: 6 },
  stepNumber: { color: gold, fontSize: 11, fontFamily: "Helvetica-Bold" },
  stepTitle: { color: forest, fontSize: 8, fontFamily: "Helvetica-Bold", marginTop: 1, marginBottom: 2 },
  stepText: { color: ink, fontSize: 6.9, lineHeight: 1.4 },
});

function DecisionSummaryPage({ data }: { data: CadastralReportData }) {
  const property = data.subjectProperty;
  const official = data.officialData;
  const text = layoutDescription(property.description);
  const sale = property.operation === "venta";
  const adminFee = parsePesoAmount(text.adminFee);
  const textPrice = parsePesoAmount(text.price);
  const pricePerM2 = sale && property.listedAreaM2 > 0 ? property.price / property.listedAreaM2 : null;
  const appraisalRatio = sale && official.cadastralAppraisal && official.cadastralAppraisal > 1000 ? property.price / official.cadastralAppraisal : null;
  const nearest = (group: string) => data.neighbourhood.groups.find(item => item.group === group && item.nearest);
  const cards: Array<[string, string, string]> = [
    [priceLabelFor(data), cop(property.price), sale ? "Valor registrado en el catálogo" : "Valor mensual registrado"],
    [sale ? "PRECIO POR M²" : "ÁREA DECLARADA", sale ? (pricePerM2 ? cop(Math.round(pricePerM2)) : "Sin dato") : areaLabel(property.listedAreaM2), sale ? `Sobre ${areaLabel(property.listedAreaM2)} declarados` : "Según la ficha del inmueble"],
    ["AVALÚO CATASTRAL", cop(official.cadastralAppraisal && official.cadastralAppraisal > 1000 ? official.cadastralAppraisal : null), appraisalRatio ? `Precio = ${appraisalRatio.toLocaleString("es-CO", { maximumFractionDigits: 2 })} veces el avalúo (referencia fiscal)` : "Referencia fiscal, no comercial"],
    ["ADMINISTRACIÓN", adminFee ? `${cop(adminFee)} / mes` : "Sin dato", adminFee ? "Según el anuncio; confirmar con paz y salvo" : "Solicitar al vendedor o a la administración"],
    [sale ? "CUOTA MENSUAL ESTIMADA" : "ESTRATO", sale ? (data.financialSimulation ? cop(Math.round(data.financialSimulation.monthlyPayment)) : "Sin simulación") : property.stratum, sale ? (data.financialSimulation ? `${data.financialSimulation.downPaymentPercent.toFixed(0)}% inicial · ${data.financialSimulation.termYears} años · ${data.financialSimulation.annualEffectiveRate.toFixed(1)}% E.A.` : "Genera el informe desde la calculadora") : "Declarado en la ficha"],
    ["ENTORNO (1.000 M)", data.neighbourhood.available ? `${data.neighbourhood.groups.reduce((sum, group) => sum + group.count, 0)} servicios` : "Sin inventario", [nearest("supermarket"), nearest("transit_station") || nearest("bus_stop"), nearest("pharmacy")].filter(Boolean).map(group => `${group!.label.split(" (")[0].split(" y ")[0]} a ${formatDistance(group!.nearest!.distanceMeters)}`).join(" · ") || "Ver página de entorno"],
  ];

  const hasId = [property.legal.chip, property.legal.nationalCadastralNumber, property.legal.cadastralId].some(value => value && !/^No (registrado|disponible)$/.test(value));
  const officialOk = official.lookupMethod === "import" || (official.recordFound === true && official.lookupMethod !== "none");
  const areaOfficial = official.officialBuiltArea ?? official.officialLotArea;
  const areaGap = areaOfficial && property.listedAreaM2 ? Math.abs(areaOfficial - property.listedAreaM2) / property.listedAreaM2 : null;
  const checklist: Array<[string, Status, string]> = [
    ["Identificación catastral", officialOk ? "ok" : hasId ? "declared" : "pending", officialOk ? `Contrastada con ${official.lookupMethod === "import" ? "Catastro Bogotá" : "el IGAC"}.` : hasId ? "Registrada en la ficha; validar con certificado catastral." : "Solicitar CHIP / número predial al propietario."],
    ["Matrícula inmobiliaria", property.legal.realEstateId !== "No registrado" ? "declared" : "pending", "Pedir certificado de tradición y libertad (vigencia menor a 30 días) para estudio de títulos, gravámenes y embargos."],
    ["Área del inmueble", areaGap === null ? "declared" : areaGap <= 0.1 ? "ok" : "pending", areaGap === null ? "Solo área declarada; confirmar con escritura o certificado catastral." : areaGap <= 0.1 ? `Coincide con el dato oficial (${areaLabel(areaOfficial)}).` : `Diferencia de ${Math.round(areaGap * 100)}% con el dato oficial (${areaLabel(areaOfficial)}); aclarar antes de ofertar.`],
    ["Precio publicado", textPrice !== null && Math.abs(textPrice - property.price) / Math.max(property.price, 1) > 0.005 ? "pending" : "declared", textPrice !== null && Math.abs(textPrice - property.price) / Math.max(property.price, 1) > 0.005 ? `El anuncio dice ${cop(textPrice)} y el catálogo ${cop(property.price)}: confirmar valor vigente.` : "Valor de oferta del catálogo; negociable según estudio de mercado."],
    ["Ubicación georreferenciada", property.coordinates ? "ok" : "pending", property.coordinates ? "Punto validado en el mapa del informe." : "Registrar coordenadas del predio."],
    ["Impuestos y administración", "pending", "Solicitar paz y salvo de predial, valorización y administración (si es propiedad horizontal)."],
    ["Norma urbana y riesgos", "pending", "Consultar uso del suelo y amenazas en la secretaría de planeación antes de reformas o cambios de uso."],
  ];
  const steps: Array<[string, string]> = sale ? [
    ["Visita y verificación", "Recorrido del inmueble, estado de acabados y validación de esta ficha."],
    ["Oferta y negociación", "Oferta por escrito con precio, forma de pago y fechas."],
    ["Promesa de compraventa", "Documento firmado con arras, plazos, cláusula penal y fecha de escritura."],
    ["Estudio de títulos y crédito", "Certificado de tradición, avalúo comercial y aprobación del banco si hay financiación."],
    ["Escritura pública", "Firma en notaría, pago de gastos notariales, beneficencia y registro."],
    ["Registro y entrega", "Inscripción en la oficina de registro, paz y salvos y acta de entrega."],
  ] : [
    ["Visita y verificación", "Recorrido del inmueble y revisión de esta ficha."],
    ["Solicitud y estudio", "Documentos del arrendatario y estudio de la aseguradora o codeudores."],
    ["Contrato de arrendamiento", "Canon, incrementos, duración, depósito y servicios incluidos."],
    ["Inventario", "Acta con estado del inmueble, fotos y lectura de servicios."],
    ["Entrega", "Firma, pago del primer canon y entrega de llaves."],
    ["Seguimiento", "Pagos, mantenimiento y renovación del contrato."],
  ];
  return <ReportPage data={data} section={sale ? "FICHA DE DECISIÓN PARA LA COMPRAVENTA" : "FICHA DE DECISIÓN PARA EL ARRIENDO"}>
    <Text style={decision.title}>{property.title}</Text>
    <Text style={decision.lead}>Resumen de las cifras clave, el estado de la información y la ruta para {sale ? "iniciar la compraventa" : "formalizar el arriendo"}. Cada dato indica si está verificado con una fuente oficial, si fue declarado en la ficha o si falta un documento.</Text>
    <View style={decision.grid}>{cards.map(([label, value, note]) => <View key={label} style={decision.card}><Text style={decision.cardLabel}>{label}</Text><Text style={decision.cardValue}>{value}</Text><Text style={decision.cardNote}>{note}</Text></View>)}</View>
    <Text style={styles.reportSectionTitle}>ESTADO DEL EXPEDIENTE</Text>
    <View style={{ marginBottom: 12 }}>
      <View style={[decision.row, decision.rowHead]}><Text style={[decision.item, decision.headText]}>ASPECTO</Text><Text style={[decision.status, decision.headText]}>ESTADO</Text><Text style={[decision.action, decision.headText]}>QUÉ SIGNIFICA / SIGUIENTE ACCIÓN</Text></View>
      {checklist.map(([item, status, action]) => <View key={item} style={decision.row} wrap={false}><Text style={decision.item}>{item}</Text><Text style={[decision.status, { color: STATUS_COLOR[status] }]}>{STATUS_LABEL[status]}</Text><Text style={decision.action}>{action}</Text></View>)}
    </View>
    <View wrap={false}>
      <Text style={styles.reportSectionTitle}>{sale ? "RUTA DE LA COMPRAVENTA" : "RUTA DEL ARRIENDO"}</Text>
      <View style={decision.steps}>{steps.map(([title, body], index) => <View key={title} style={decision.step}><Text style={decision.stepNumber}>{String(index + 1).padStart(2, "0")}</Text><Text style={decision.stepTitle}>{title}</Text><Text style={decision.stepText}>{body}</Text></View>)}</View>
    </View>
  </ReportPage>;
}

const DOCUMENTS = [
  ["Certificado de tradición y libertad", "Oficina de Registro (SNR), vigencia menor a 30 días"],
  ["Escritura pública de adquisición", "Título del vendedor y linderos"],
  ["Certificado catastral", "Catastro municipal / UAECD / IGAC"],
  ["Paz y salvo de impuesto predial", "Secretaría de Hacienda del municipio"],
  ["Paz y salvo de valorización", "Entidad de valorización del municipio"],
  ["Paz y salvo de administración", "Y reglamento de propiedad horizontal"],
  ["Recibos de servicios públicos", "Al día, para la entrega"],
  ["Documento de identidad del vendedor", "Certificado de existencia si es persona jurídica"],
];

function DocumentsChecklist() {
  return <View wrap={false} style={{ marginTop: 6 }}>
    <Text style={styles.reportSectionTitle}>DOCUMENTOS PARA LA COMPRAVENTA</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {DOCUMENTS.map(([name, detail]) => <View key={name} style={{ width: "49.2%", flexDirection: "row", gap: 7, alignItems: "flex-start", paddingVertical: 4 }}>
        <View style={{ width: 9, height: 9, borderWidth: 1, borderColor: forest, marginTop: 1 }}/>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 7.6, fontFamily: "Helvetica-Bold", color: ink }}>{name}</Text><Text style={{ fontSize: 6.8, color: muted, marginTop: 1 }}>{detail}</Text></View>
      </View>)}
    </View>
  </View>;
}

const near = StyleSheet.create({
  intro: { color: muted, fontSize: 7.5, lineHeight: 1.45, marginBottom: 7 },
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: line, paddingVertical: 5.5, paddingHorizontal: 5 },
  head: { backgroundColor: "#eef1f3" },
  cellGroup: { width: "34%", fontSize: 7.5, fontFamily: "Helvetica-Bold", color: ink, paddingRight: 6 },
  cellCount: { width: "12%", fontSize: 8, fontFamily: "Helvetica-Bold", color: forest, textAlign: "center" },
  cellName: { width: "38%", fontSize: 7.5, color: ink, paddingRight: 6 },
  cellDistance: { width: "16%", fontSize: 7.5, color: forest, fontFamily: "Helvetica-Bold", textAlign: "right" },
  headText: { fontSize: 6.8, color: muted, fontFamily: "Helvetica-Bold", letterSpacing: 0.6 },
  brands: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 8 },
  brand: { borderWidth: 1, borderColor: gold, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 8, fontSize: 7.5, color: forest },
  empty: { backgroundColor: pale, borderLeftWidth: 3, borderLeftColor: gold, padding: 10, color: ink, fontSize: 8, lineHeight: 1.5 },
});

function NeighbourhoodSection({ data }: { data: CadastralReportData }) {
  const area = data.neighbourhood;
  const radius = area.radiusMeters.toLocaleString("es-CO");
  if (!area.available) {
    return <View wrap={false}><Text style={styles.reportSectionTitle}>02B · ENTORNO INMEDIATO ({radius} M)</Text>
      <Text style={near.empty}>El inventario de servicios cercanos (centros comerciales, supermercados, droguerías, transporte, colegios e iglesias) se actualiza desde OpenStreetMap al sincronizar el inmueble en el panel de administración y aún no está disponible para esta ficha.</Text></View>;
  }
  const groups = area.groups.filter(group => group.count > 0);
  const missing = area.groups.filter(group => group.count === 0).map(group => group.label.split(" (")[0].toLowerCase());
  return <View>
    <Text style={styles.reportSectionTitle}>02B · ENTORNO INMEDIATO ({radius} M)</Text>
    <Text style={near.intro}>Servicios registrados en OpenStreetMap dentro de un radio de {radius} m. Distancias en línea recta desde el punto del inmueble; la cobertura de la fuente puede variar por sector.</Text>
    <View style={[near.row, near.head]}><Text style={[near.cellGroup, near.headText]}>CATEGORÍA</Text><Text style={[near.cellCount, near.headText]}>EN {radius} M</Text><Text style={[near.cellName, near.headText]}>MÁS CERCANO</Text><Text style={[near.cellDistance, near.headText]}>DISTANCIA</Text></View>
    {groups.map(group => <View key={group.group} style={near.row} wrap={false}>
      <Text style={near.cellGroup}>{group.label}</Text>
      <Text style={near.cellCount}>{group.count}</Text>
      <Text style={near.cellName}>{group.nearest?.name || "Sin nombre registrado"}</Text>
      <Text style={near.cellDistance}>{group.nearest ? formatDistance(group.nearest.distanceMeters) : "—"}</Text>
    </View>)}
    {area.brands.length > 0 && <View wrap={false}>
      <Text style={[styles.reportSectionTitle, { marginTop: 12 }]}>MARCAS Y CADENAS CERCANAS</Text>
      <View style={near.brands}>{area.brands.map(brand => <Text key={brand.brand} style={near.brand}>{brand.count} {brand.brand} · {brand.count > 1 ? "el más cercano a " : "a "}{formatDistance(brand.nearestMeters)}</Text>)}</View>
    </View>}
    {missing.length > 0 && <Text style={[styles.sourceNote, { marginTop: 8 }]}>Sin registros en el radio: {missing.join(", ")}.</Text>}
    <Text style={styles.sourceNote}>Fuente: © colaboradores de OpenStreetMap (ODbL){area.fetchedAt ? `, consulta del ${dateLabel(area.fetchedAt)}` : ""}.</Text>
  </View>;
}

const closing = StyleSheet.create({
  page: { backgroundColor: forest, paddingTop: 54, paddingHorizontal: 54, paddingBottom: 54, fontFamily: "Helvetica", color: "#fff" },
  kicker: { color: gold, fontSize: 8, letterSpacing: 2, fontFamily: "Helvetica-Bold", marginBottom: 14 },
  title: { color: "#fff", fontSize: 30, fontFamily: "Helvetica-Bold", lineHeight: 1.15, marginBottom: 14 },
  lead: { color: "#d6ddd8", fontSize: 11, lineHeight: 1.6, marginBottom: 26 },
  steps: { flexDirection: "row", gap: 10, marginBottom: 30 },
  step: { flex: 1, borderTopWidth: 2, borderTopColor: gold, paddingTop: 10 },
  stepNumber: { color: gold, fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  stepTitle: { color: "#fff", fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  stepText: { color: "#c3ccc6", fontSize: 8.5, lineHeight: 1.5 },
  card: { backgroundColor: "#173327", borderRadius: 10, padding: 22, borderWidth: 1, borderColor: "#2c4a3d" },
  callLabel: { color: gold, fontSize: 8, letterSpacing: 1.6, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  phone: { color: "#fff", fontSize: 30, fontFamily: "Helvetica-Bold", marginBottom: 14 },
  button: { backgroundColor: gold, color: forest, fontSize: 11, fontFamily: "Helvetica-Bold", paddingVertical: 11, paddingHorizontal: 18, borderRadius: 20, textDecoration: "none", alignSelf: "flex-start" },
  advisor: { marginTop: 18, color: "#fff", fontSize: 10, fontFamily: "Helvetica-Bold" },
  advisorRole: { color: "#c3ccc6", fontSize: 8.5, marginTop: 2 },
  fine: { position: "absolute", left: 54, right: 54, bottom: 30, color: "#8fa198", fontSize: 7, lineHeight: 1.5 },
});

function ClosingCallPage({ data }: { data: CadastralReportData }) {
  const firstName = data.client?.name.split(" ")[0];
  const phone = data.advisor.whatsapp;
  const pretty = phone.length === 12 && phone.startsWith("57") ? `+57 ${phone.slice(2, 5)} ${phone.slice(5, 8)} ${phone.slice(8)}` : `+${phone}`;
  const message = encodeURIComponent(`Hola ${data.advisor.name.trim()}, recibí el informe ${data.metadata.reportId} de "${data.subjectProperty.title}" y quiero agendar una visita.`);
  return <Page size="A4" style={closing.page}>
    <Text style={closing.kicker}>SIGUIENTE PASO</Text>
    <Text style={closing.title}>{firstName ? `${firstName}, conozcamos` : "Conozcamos"} este inmueble en persona.</Text>
    <Text style={closing.lead}>Los datos de este informe son el punto de partida. En una visita revisamos juntos acabados, entorno, documentos y la mejor forma de financiar tu compra o inversión. Agenda hoy tu cita: los inmuebles con buena relación precio-ubicación se mueven rápido.</Text>
    <View style={closing.steps}>
      {[["1", "Llama o escribe", "Cuéntanos qué día y hora te queda mejor."], ["2", "Visita guiada", "Recorremos el inmueble y resolvemos tus dudas técnicas."], ["3", "Decide con datos", "Te acompañamos en oferta, crédito y documentos."]].map(([number, title, body]) => <View key={number} style={closing.step}><Text style={closing.stepNumber}>{number}</Text><Text style={closing.stepTitle}>{title}</Text><Text style={closing.stepText}>{body}</Text></View>)}
    </View>
    <View style={closing.card}>
      <Text style={closing.callLabel}>LLAMA O ESCRIBE PARA AGENDAR TU CITA</Text>
      <Text style={closing.phone}>{pretty}</Text>
      <Link src={`https://wa.me/${phone}?text=${message}`} style={closing.button}>Agendar visita por WhatsApp</Link>
      <Text style={closing.advisor}>{data.advisor.name}</Text>
      <Text style={closing.advisorRole}>{data.advisor.role} · Atención personalizada</Text>
    </View>
    <Text style={closing.fine}>Informe {data.metadata.reportId} · emitido el {dateLabel(data.metadata.issueDate)}{data.brand.issuer ? ` por ${data.brand.issuer}` : ""}. Precio sujeto a disponibilidad y confirmación al momento de la visita. Al escribir por WhatsApp se adjunta el código del informe para atenderte más rápido.</Text>
  </Page>;
}

function ReportTableRow({ label, value, detail = "", darkMode = false }: { label: string; value: string; detail?: string; darkMode?: boolean }) {
  const cellStyle = darkMode ? styles.financeTableCell : styles.reportCell;
  return <View style={darkMode ? styles.financeTableRow : styles.reportRow}>
    <Text style={[cellStyle, darkMode ? styles.financeTableLabel : styles.reportLabel]}>{label}</Text>
    <Text style={cellStyle}>{value || "Sin dato"}</Text>
    <Text style={[cellStyle, darkMode ? styles.financeTableDetail : styles.reportDetail]}>{detail || "Sin dato disponible"}</Text>
  </View>;
}

function ReportHeader({ section, data, darkMode = false }: { section: string; data: CadastralReportData; darkMode?: boolean }) {
  return <View style={darkMode ? styles.financeReportHeader : styles.reportHeader} fixed>
    <View style={styles.reportBrand}><Text style={darkMode ? styles.financeBrandMark : styles.reportBrandMark}>{data.brand.mark}</Text><View><Text style={darkMode ? styles.financeBrandName : styles.reportBrandName}>{data.brand.name.toUpperCase()}</Text><Text style={darkMode ? styles.financeBrandSub : styles.reportBrandSub}>{section}</Text></View></View>
    <View style={darkMode ? styles.financeHeaderMeta : styles.reportHeaderMeta}><Text>{data.metadata.reportId}</Text><Text>{dateLabel(data.metadata.issueDate)}</Text></View>
  </View>;
}

/**
 * Every inner page: header and footer are `fixed` and declared before the content,
 * so react-pdf repeats both on continuation pages when a section overflows.
 */
function ReportPage({ data, section, darkMode = false, children }: { data: CadastralReportData; section: string; darkMode?: boolean; children: ReactNode }) {
  return <Page size="A4" style={darkMode ? styles.finance : styles.page}>
    <Footer data={data} darkMode={darkMode}/>
    <ReportHeader section={section} data={data} darkMode={darkMode}/>
    {children}
  </Page>;
}

export default function ValuationReportDocument({ data }: { data: CadastralReportData }) {
  const property = data.subjectProperty;
  const simulation = data.financialSimulation;
  const money = (value: number) => cop(value);
  const monthlyCashColor = simulation && simulation.monthlyCashFlow < 0 ? "#b52e36" : "#187344";
  const cadastralNumber = property.legal.nationalCadastralNumber;
  return <Document title={`Informe Predial e Inteligencia Territorial con Plan Financiero - ${property.title}`} author={data.brand.name} subject="Informe predial, territorial y simulación financiera">
    <Page size="A4" style={styles.cover}>
      <View style={styles.coverHeader}><View style={styles.coverBrand}><View style={styles.coverBrandMark}><Text>{data.brand.mark}</Text></View><View><Text style={styles.coverBrandName}>{data.brand.name.toUpperCase()}</Text><Text style={styles.coverBrandSub}>{data.brand.subtitle.toUpperCase()}</Text></View></View><Text style={styles.coverBadge}>DOSSIER DE INTELIGENCIA</Text></View>
      <View style={{ height: 120 }}/>
      <Text style={styles.eyebrow}>INFORME TÉCNICO INMOBILIARIO Y FINANCIERO</Text>
      <Text style={styles.coverTitle}>Estudio Catastral,{"\n"}Territorial y Plan{"\n"}de Inversión</Text>
      <Text style={styles.coverAddress}>{property.title} · {data.officialData.municipality || property.address}</Text>
      <View style={styles.coverIdentity}>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>{property.operation === "arriendo" ? "CANON MENSUAL" : "PRECIO DE OFERTA"}</Text><Text style={styles.coverMetaValue}>{cop(property.price)}</Text></View>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>MUNICIPIO · DIVIPOLA</Text><Text style={styles.coverMetaValue}>{data.officialData.municipality || property.address} · {property.municipalityCode || "Sin validar"}</Text></View>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>CÓDIGO DE INFORME</Text><Text style={styles.coverMetaValue}>{data.metadata.reportId}</Text></View>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>FECHA DE EMISIÓN</Text><Text style={styles.coverMetaValue}>{dateLabel(data.metadata.issueDate)}</Text></View>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>CHIP CATASTRAL</Text><Text style={styles.coverMetaValue}>{property.legal.chip}</Text></View>
        <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>NÚMERO PREDIAL NACIONAL (30D)</Text><Text style={styles.coverMetaValue}>{cadastralNumber}</Text></View>
        {data.client && <View style={styles.coverIdentityCell}><Text style={styles.coverMetaLabel}>PREPARADO PARA</Text><Text style={styles.coverMetaValue}>{data.client.name}</Text></View>}
      </View>
      <View style={styles.coverFooter}><Text>Preparado por: {data.advisor.name} · {data.advisor.role}</Text><Text>Consultoría Inmobiliaria e Inteligencia Territorial</Text></View>
    </Page>

    <DecisionSummaryPage data={data}/>

    <PropertyShowcasePage data={data}/>

    <ReportPage data={data} section="01 · IDENTIFICACIÓN PREDIAL Y DOCUMENTOS">
      <View style={styles.reportMetrics}>
        {[["AVALÚO CATASTRAL",cop(data.officialData.cadastralAppraisal),"Referencia fiscal"],["ÁREA DE TERRENO",areaLabel(data.officialData.officialLotArea),"Fuente catastral"],["ÁREA CONSTRUIDA",areaLabel(data.officialData.officialBuiltArea),"Dato oficial disponible"],["MÉTODO DE CONSULTA",data.officialData.lookupMethod === "cadastral_id" ? "Número predial" : data.officialData.lookupMethod === "coordinates" ? "Coordenadas" : data.officialData.lookupMethod === "import" ? "Catastro Bogotá" : "Sin consulta","Identificador / punto"]].map(([label,value,note])=><View key={label} style={styles.reportMetric}><Text style={styles.reportMetricLabel}>{label}</Text><Text style={styles.reportMetricValue}>{value}</Text><Text style={styles.reportMetricNote}>{note}</Text></View>)}
      </View>
      <Text style={styles.reportSectionTitle}>01 · IDENTIFICACIÓN PREDIAL E INFORMACIÓN CATASTRAL</Text>
      <View style={styles.reportTable}>
        <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>PARÁMETRO PREDIAL</Text><Text style={styles.reportCell}>FICHA DEL INMUEBLE</Text><Text style={styles.reportCell}>DATO CATASTRAL / FUENTE</Text></View>
        <ReportTableRow label="Tipo / Destinación" value={property.type} detail={data.officialData.economicDestination || "No disponible"}/>
        <ReportTableRow label="Cédula catastral" value={property.legal.cadastralId} detail={data.officialData.bogota?.cadastralId ? `Catastro Bogotá: ${data.officialData.bogota.cadastralId}` : property.legal.cadastralId === "No registrado" ? "No reportada por la fuente" : "Registrada en ficha"}/>
        <ReportTableRow label="CHIP (Bogotá)" value={property.legal.chip} detail={data.officialData.bogota?.chip ? `Catastro Bogotá: ${data.officialData.bogota.chip}` : property.legal.chip === "No registrado" ? "Solo aplica a predios de Bogotá" : "Registrado en ficha"}/>
        <ReportTableRow label="Número Predial Nacional (30 dígitos)" value={cadastralNumber} detail={data.officialData.cadastralNumber || "No reportado por la fuente"}/>
        <ReportTableRow label="Matrícula inmobiliaria" value={property.legal.realEstateId} detail="Registro suministrado en ficha"/>
        <ReportTableRow label="Coordenadas WGS84" value={property.coordinates ? `${property.coordinates.lat.toFixed(6)}, ${property.coordinates.lng.toFixed(6)}` : "Sin dato"} detail={property.coordinates ? "Punto georreferenciado" : "Sin coordenadas"}/>
        <ReportTableRow label="Área (ficha / catastro)" value={`${areaLabel(property.listedAreaM2)} declarada`} detail={data.officialData.officialBuiltArea !== null || data.officialData.officialLotArea !== null ? `Construida ${areaLabel(data.officialData.officialBuiltArea)} · terreno ${areaLabel(data.officialData.officialLotArea)}` : "Sin dato oficial"}/>
        <ReportTableRow label="Estrato" value={property.stratum} detail={data.officialData.stratum === "Sin dato" ? "Sin dato oficial" : "Declarado en la ficha"}/>
        <ReportTableRow label="Habitaciones" value={`${property.bedrooms}`} detail="Declaradas en la ficha"/>
        <ReportTableRow label="Baños / parqueaderos / depósitos" value={`${property.bathrooms} / ${property.garages} / ${property.deposits}`} detail="Características de la ficha"/>
        <ReportTableRow label="Municipio / Código DIVIPOLA" value={property.address} detail={`${data.officialData.municipality || "Sin dato"}${data.officialData.municipalityCode ? ` (${data.officialData.municipalityCode})` : ""}`}/>
        <ReportTableRow label="Gestor catastral / vigencia" value={data.officialData.cadastralManager || "Sin dato"} detail={data.officialData.cadastralUpdate ? `${data.officialData.cadastralUpdate.status || "Sin estado"}${data.officialData.cadastralUpdate.updateYear ? ` · actualización ${data.officialData.cadastralUpdate.updateYear}` : ""}` : "Sin dato"}/>
        {data.officialData.parcelAddress && <ReportTableRow label="Dirección catastral" value={data.officialData.parcelAddress} detail={data.officialData.lookupMethod === "import" ? "Reportada por Catastro Bogotá (UAECD)" : "Reportada por el IGAC"}/>}
        {data.officialData.buildings.length > 0 && <ReportTableRow label="Construcciones catastrales" value={`${data.officialData.buildings.length} unidad(es)`} detail={data.officialData.buildings.slice(0, 3).map(item => `${item.use}${item.areaM2 !== null ? ` ${areaLabel(item.areaM2)}` : ""}${item.floors ? ` · ${item.floors} piso(s)` : ""}`).join(" | ")}/>}
      </View>
      {property.dossierSections.length > 0 && <View style={styles.section} wrap={false}><Text style={styles.reportSectionTitle}>CARACTERÍSTICAS Y DISTRIBUCIÓN</Text><View style={{ flexDirection: "row", gap: 10 }}>{property.dossierSections.slice(0, 3).map((section, index) => <View key={`${section.title}-${index}`} style={{ flex: 1 }}><Text style={{ color: forest, fontSize: 7, fontFamily: "Helvetica-Bold", marginBottom: 2 }}>{section.title}</Text>{section.description && <Text style={{ color: muted, fontSize: 6.5, lineHeight: 1.25 }}>{section.description}</Text>}{section.items?.slice(0, 4).map((item, itemIndex) => <Text key={`${index}-${itemIndex}`} style={{ color: ink, fontSize: 6.5, lineHeight: 1.2 }}>• {item}</Text>)}</View>)}</View></View>}
      {property.operation === "venta" && <DocumentsChecklist/>}
      <Text style={styles.sourceNote}>Los datos oficiales (IGAC/DANE vía Croma) se consultan una sola vez, al registrar el inmueble, y quedan guardados en la plataforma; este informe no realiza consultas externas a esas fuentes. El avalúo catastral es una referencia fiscal, no un avalúo comercial. Si una fuente no responde o no encuentra el predio, se indica “Sin dato”.</Text>
    </ReportPage>


    <BogotaCadastrePage data={data}/>

    <ReportPage data={data} section="02 · UBICACIÓN Y ENTORNO INMEDIATO">
      <Text style={styles.reportSectionTitle}>02 · UBICACIÓN Y RADIO DE ANÁLISIS</Text>
      {property.staticMapBase64 ? <Image src={property.staticMapBase64} style={styles.reportMap}/> : <View style={[styles.reportMap,styles.reportMapPlaceholder]}><Text>Mapa no disponible: {property.mapUnavailableReason || "causa no identificada"} · Radio de análisis {data.geoSpatialContext.poiSearchRadiusUsed.toLocaleString("es-CO")} m</Text></View>}
      {property.staticMapBase64 && <Text style={styles.reportMapCaption}>Punto dorado: inmueble · círculo: radio de análisis de {data.geoSpatialContext.poiSearchRadiusUsed.toLocaleString("es-CO")} m · puntos azules: servicios más cercanos (OpenStreetMap). {property.mapAttribution || ""}</Text>}
      <NeighbourhoodSection data={data}/>
    </ReportPage>


    <ReportPage data={data} section="03 · ANÁLISIS DE INVERSIÓN Y CORRIDA FINANCIERA" darkMode>
      {simulation ? <>
        <View style={styles.reportMetrics}>
          {[[`CUOTA INICIAL (${simulation.downPaymentPercent.toFixed(0)}%)`,money(simulation.downPaymentValue),"Recursos propios"],["CAPITAL FINANCIADO",money(simulation.financedCapital),"Saldo proyectado"],["CUOTA MENSUAL ESTIMADA",money(simulation.monthlyPayment),`Tasa E.A. ${simulation.annualEffectiveRate.toFixed(2)}%`],["FLUJO MENSUAL ESTIMADO",money(simulation.monthlyCashFlow),simulation.estimatedRent > 0 ? "Después de cuota de crédito" : "Sin ingreso de arriendo"]].map(([label,value,note],index)=><View key={label} style={styles.reportMetric}><Text style={styles.reportMetricLabel}>{label}</Text><Text style={[styles.reportMetricValue,index===3?{color:monthlyCashColor}:{}]}>{value}</Text><Text style={styles.reportMetricNote}>{note}</Text></View>)}
        </View>
        <Text style={styles.financeSectionTitle}>03 · CÁLCULOS EJECUTADOS EN LA CALCULADORA DE INVERSIÓN</Text>
        <View style={styles.financeTable}>
          <View style={[styles.financeTableRow,styles.financeTableHead]}><Text style={[styles.financeTableCell,styles.financeTableLabel]}>VARIABLE DEL ANÁLISIS</Text><Text style={styles.financeTableCell}>VALOR / PORCENTAJE CALCULADO</Text><Text style={styles.financeTableCell}>DETALLE FINANCIERO</Text></View>
          <ReportTableRow label="Valor del inmueble" value={money(simulation.propertyValue)} detail="Precio registrado en el catálogo al generar el informe" darkMode/>
          <ReportTableRow label="Porcentaje de cuota inicial" value={`${simulation.downPaymentPercent.toFixed(2)}%`} detail="Porcentaje seleccionado por el usuario" darkMode/>
          <ReportTableRow label="Valor de cuota inicial" value={money(simulation.downPaymentValue)} detail="Valor del inmueble × porcentaje inicial" darkMode/>
          <ReportTableRow label="Capital financiado" value={money(simulation.financedCapital)} detail="Valor del inmueble menos cuota inicial" darkMode/>
          <ReportTableRow label="Tasa efectiva anual (E.A.)" value={`${simulation.annualEffectiveRate.toFixed(2)}% E.A.`} detail="Convertida a tasa efectiva mensual para amortización" darkMode/>
          <ReportTableRow label="Plazo de financiación" value={`${simulation.termYears} años (${simulation.termYears * 12} meses)`} detail="Amortización estimada de cuota fija" darkMode/>
          <ReportTableRow label="Cuota mensual del crédito" value={`${money(simulation.monthlyPayment)} / mes`} detail="Simulación sin seguros ni cargos bancarios; no es oferta de crédito" darkMode/>
          <ReportTableRow label="Arriendo mensual estimado" value={`${money(simulation.estimatedRent)} / mes`} detail="Valor ingresado por el usuario" darkMode/>
          <ReportTableRow label="Rentabilidad bruta anual" value={`${simulation.grossAnnualYield.toFixed(2)}%`} detail="Arriendo mensual × 12 / valor del inmueble" darkMode/>
          <ReportTableRow label="Flujo neto mensual proyectado" value={`${money(simulation.monthlyCashFlow)} / mes`} detail="Arriendo estimado menos cuota de crédito" darkMode/>
        </View>
        <View style={styles.callout}><Text style={styles.calloutText}>El flujo resta la cuota del crédito al arriendo estimado. No incluye administración, impuestos, seguros, mantenimiento, vacancia ni otros costos. No se agregan escenarios de renta por zona sin una fuente configurable y verificada.</Text></View>
      </> : <View style={styles.callout}><Text style={styles.calloutText}>No se recibió una simulación. Genera el informe desde la calculadora del inmueble para incluir la corrida financiera vigente.</Text></View>}
    </ReportPage>


    <ReportPage data={data} section="04 · NORMA, PERFIL MUNICIPAL Y ALCANCE">
      <Text style={styles.reportSectionTitle}>04 · NORMA URBANA (POT) Y RIESGOS</Text>
      <View style={styles.reportTable}>
        <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>DIMENSIÓN TERRITORIAL</Text><Text style={styles.reportCell}>INDICADOR / NORMA POT</Text><Text style={styles.reportCell}>DIAGNÓSTICO / COBERTURA</Text></View>
        <ReportTableRow label="Uso de suelo (POT)" value={data.geoSpatialContext.potNormative.landUse} detail="No reemplaza concepto de autoridad municipal"/>
        <ReportTableRow label="Altura / tratamiento" value={`${data.geoSpatialContext.potNormative.maxHeight} / ${data.geoSpatialContext.potNormative.treatment}`} detail="Sin dato si no hay consulta municipal verificable"/>
        <ReportTableRow label="Riesgos / amenazas" value={`${data.predictiveAnalysis.physicalRisks.landslide} · ${data.predictiveAnalysis.physicalRisks.flooding}`} detail="Remoción en masa / inundación"/>
      </View>
      <Text style={styles.reportSectionTitle}>04B · PERFIL MUNICIPAL DANE · {(data.geoSpatialContext.dane.municipality || "MUNICIPIO SIN IDENTIFICAR").toUpperCase()}{data.geoSpatialContext.dane.municipalityCode ? ` (DIVIPOLA ${data.geoSpatialContext.dane.municipalityCode})` : ""}</Text>
      <View style={styles.reportTable}>
        <View style={[styles.reportRow,styles.reportTableHead]}><Text style={[styles.reportCell,styles.reportLabel]}>INDICADOR DANE</Text><Text style={styles.reportCell}>VALOR REGISTRADO</Text><Text style={styles.reportCell}>CAPA / COBERTURA</Text></View>
        <ReportTableRow label="Población / hogares" value={data.geoSpatialContext.dane.censusAvailable ? `${data.geoSpatialContext.dane.population?.toLocaleString("es-CO") ?? "Sin dato en fuente"} / ${data.geoSpatialContext.dane.households?.toLocaleString("es-CO") ?? "Sin dato en fuente"}` : "Sin dato municipal"} detail="Agregado municipal · DANE"/>
        <ReportTableRow label="Viviendas / año censal" value={data.geoSpatialContext.dane.censusAvailable ? `${data.geoSpatialContext.dane.dwellings?.toLocaleString("es-CO") ?? "Sin dato en fuente"} / ${data.geoSpatialContext.dane.censusYear ?? "Sin dato en fuente"}` : "Sin dato municipal"} detail="DANE"/>
        <ReportTableRow label="IPM municipal" value={!data.geoSpatialContext.dane.ipmAvailable ? "Sin dato municipal" : data.geoSpatialContext.dane.ipm === null ? "Sin dato en fuente" : `${data.geoSpatialContext.dane.ipm.toLocaleString("es-CO")}%`} detail={data.geoSpatialContext.dane.ipmUrban !== null ? `Urbano ${data.geoSpatialContext.dane.ipmUrban.toLocaleString("es-CO")}% · rural ${data.geoSpatialContext.dane.ipmRural?.toLocaleString("es-CO") ?? "s/d"}% · no es una medición del inmueble` : "No corresponde a una medición individual del inmueble"}/>
        {data.geoSpatialContext.dane.municipalStratumDistribution && <ReportTableRow label="Viviendas por estrato" value={stratumSummary(data.geoSpatialContext.dane.municipalStratumDistribution)} detail="Distribución municipal · censo DANE"/>}
        <ReportTableRow label="Catalizadores de valorización" value={data.predictiveAnalysis.capitalGainCatalysts.length ? `${data.predictiveAnalysis.capitalGainCatalysts.length} identificados` : "Sin proyectos verificables"} detail="Fuentes disponibles al generar"/>
      </View>
      <Text style={styles.sourceNote}>Trazabilidad: catastro {data.officialData.lookupMethod === "import" ? "Bogotá (UAECD)" : "IGAC vía Croma"} ({data.officialData.lookupMethod === "cadastral_id" ? "por número predial" : data.officialData.lookupMethod === "coordinates" ? "por coordenadas" : data.officialData.lookupMethod === "import" ? "archivo de Catastro Bogotá" : "sin consulta de predio"});{data.officialData.checkedAt ? ` fecha ${dateLabel(data.officialData.checkedAt)};` : " sin fecha confirmada por la fuente;"} estadísticas DANE{data.geoSpatialContext.dane.asOf ? ` con corte ${dateLabel(data.geoSpatialContext.dane.asOf)}` : " sin fecha de corte disponible"}. Precio mostrado: valor de oferta registrado en la plataforma, no avalúo comercial.</Text>
      {data.warnings.length > 0 && <View style={[styles.callout, { marginTop: 6, marginBottom: 6 }]} wrap={false}><Text style={styles.calloutText}>VALIDACIONES Y FUENTES PENDIENTES: {data.warnings.slice(0, 4).join(" ")}</Text></View>}
      <Text style={styles.sourceNote}>Alcance: informe técnico-comercial automático basado en la ficha del inmueble y fuentes públicas disponibles. No es un avalúo (Ley 1673 de 2013) y no sustituye visita pericial, certificado de tradición y libertad, estudio de títulos, avalúo comercial de un avaluador inscrito en el RAA ni concepto de uso del suelo. La simulación financiera no es una oferta de crédito. La geometría y los datos territoriales son referenciales; pueden variar según cobertura y fecha de consulta. Metodología completa en el sitio web, sección «Metodología del informe».</Text>
    </ReportPage>

    <ClosingCallPage data={data}/>
  </Document>;
}
