"use client";
import Link from "next/link";
import { usePropertyApp } from "@/components/AppProvider";
import { formatLegalId, legalDisplayName, LEGAL_VERSION_LABEL } from "@/lib/legal";
import { usePlatformLegal } from "./usePlatformLegal";
import { LegalShell, Responsible } from "./LegalShell";

/** Política de tratamiento de datos personales (Ley 1581 de 2012, Decreto 1074 de 2015). */
export default function PrivacyPolicy() {
  const { settings, organization } = usePropertyApp();
  const platform = usePlatformLegal();
  const name = legalDisplayName(settings);
  const channel = settings.legalEmail?.trim()
    ? <>el correo <a href={`mailto:${settings.legalEmail.trim()}`}>{settings.legalEmail.trim()}</a> o el WhatsApp {settings.phone}</>
    : <>el WhatsApp o teléfono {settings.phone}</>;
  // On an agency's own site, the platform operator processes the data on its behalf.
  const platformIsSomeoneElse = platform && organization && legalDisplayName(platform) && legalDisplayName(platform) !== name;

  return <LegalShell eyebrow="DATOS PERSONALES" title="Política de tratamiento de datos personales" version={LEGAL_VERSION_LABEL}>
    <p>Esta política explica cómo se recogen, usan y protegen los datos personales que compartes en este sitio, conforme a la Ley 1581 de 2012, el Decreto 1074 de 2015 (Decreto 1377 de 2013) y demás normas de protección de datos en Colombia.</p>

    <h2>1. Responsable del tratamiento</h2>
    <Responsible identity={settings} phone={settings.phone}/>

    <h2>2. Datos que tratamos</h2>
    <ul>
      <li><b>Solicitudes sobre inmuebles:</b> nombre, teléfono, inmueble de interés y el mensaje o escenario financiero que decidas compartir.</li>
      <li><b>Solicitudes de propietarios</b> (vender o arrendar): nombre, teléfono, ciudad o zona, tipo de inmueble y valor esperado.</li>
      <li><b>Informe técnico y financiero:</b> el nombre y el WhatsApp que escribes se usan solo para personalizar el documento. Solo se guardan si marcas la casilla para que un asesor te contacte.</li>
      <li><b>Usuarios del panel</b> (inmobiliarias y asesores): correo electrónico y contraseña cifrada, además de los registros de actividad necesarios para la seguridad de la cuenta.</li>
      <li><b>Datos técnicos:</b> los inmuebles guardados como favoritos quedan solo en tu navegador. Usamos cookies estrictamente necesarias para mantener la sesión de quienes ingresan al panel. No usamos cookies publicitarias.</li>
    </ul>
    <p>No solicitamos datos sensibles (salud, origen racial, orientación política o religiosa, biometría) ni datos de niñas, niños y adolescentes.</p>

    <h2>3. Finalidades</h2>
    <ul>
      <li>Responder tu solicitud y contactarte por teléfono o WhatsApp sobre el inmueble o el servicio que pediste.</li>
      <li>Coordinar visitas, gestionar la venta o el arriendo de tu inmueble y hacer seguimiento a la solicitud.</li>
      <li>Generar el informe técnico y financiero que pidas.</li>
      <li>Administrar las cuentas del panel, prevenir fraudes y mantener la seguridad del servicio.</li>
      <li>Cumplir obligaciones legales, contables y tributarias.</li>
    </ul>
    <p>No vendemos ni cedemos tus datos a terceros para publicidad. No enviamos mensajes comerciales distintos de la respuesta a tu solicitud sin una autorización adicional.</p>

    <h2>4. Encargados y transferencias</h2>
    <p>Para operar el sitio, tus datos son tratados por cuenta del responsable, bajo contrato y solo para las finalidades anteriores, por:</p>
    <ul>
      {platformIsSomeoneElse && <li><b>{legalDisplayName(platform)}</b> ({platform.brandName}){formatLegalId(platform) ? `, ${formatLegalId(platform)}` : ""}: proveedor de la plataforma tecnológica del sitio.</li>}
      <li><b>Supabase</b> (base de datos, autenticación y archivos) y <b>Vercel</b> (alojamiento del sitio). Sus servidores están en Estados Unidos, por lo que hay una transmisión internacional de datos protegida con garantías contractuales de seguridad y confidencialidad.</li>
      <li><b>Wompi</b> (Bancolombia), solo para los pagos de planes que hacen las inmobiliarias. Los visitantes no realizan pagos en este sitio.</li>
    </ul>

    <h2>5. Tus derechos</h2>
    <p>Como titular puedes, de forma gratuita (art. 8 de la Ley 1581 de 2012):</p>
    <ul>
      <li>Conocer, actualizar y rectificar tus datos.</li>
      <li>Solicitar prueba de la autorización que otorgaste.</li>
      <li>Ser informado sobre el uso que se ha dado a tus datos.</li>
      <li>Revocar la autorización o pedir la supresión de tus datos cuando no exista un deber legal o contractual de conservarlos.</li>
      <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC), una vez agotado el trámite de consulta o reclamo ante el responsable.</li>
    </ul>

    <h2>6. Cómo ejercer tus derechos</h2>
    <p>Escríbenos a {channel}, indicando tu nombre, tu número de identificación, lo que solicitas y un medio para responderte.</p>
    <ul>
      <li><b>Consultas:</b> se responden en máximo 10 días hábiles, prorrogables 5 días hábiles más, con aviso previo (art. 14).</li>
      <li><b>Reclamos</b> (corrección, actualización, supresión o incumplimiento): se responden en máximo 15 días hábiles, prorrogables 8 días hábiles más (art. 15). Si el reclamo está incompleto, te pediremos completarlo dentro de los 5 días siguientes. Si pasan 2 meses sin respuesta, se entenderá que desististe.</li>
    </ul>

    <h2>7. Conservación y seguridad</h2>
    <p>Las solicitudes se conservan mientras se atienden y hasta 24 meses después del último contacto, salvo que la ley exija un plazo mayor o pidas antes su supresión. Aplicamos cifrado en tránsito, control de acceso por inmobiliaria y por rol, y contraseñas cifradas. Ningún sistema es totalmente infalible. Si ocurre un incidente que afecte tus datos, se informará a la SIC y a los titulares afectados.</p>

    <h2>8. Vigencia y cambios</h2>
    <p>Esta política rige desde el {LEGAL_VERSION_LABEL}. Si cambia de forma sustancial, publicaremos la nueva versión en esta página. Cada autorización queda registrada con la versión vigente cuando la diste.</p>
    <p className="legal-related">Consulta también los <Link href="/terminos">términos y condiciones</Link> y la <Link href="/metodologia">metodología del informe</Link>.</p>
  </LegalShell>;
}
