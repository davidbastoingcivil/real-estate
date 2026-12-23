import type { ReactNode } from "react";
import { formatLegalId, legalDisplayName, type LegalIdentity } from "@/lib/legal";

export function LegalShell({ eyebrow, title, version, children }: { eyebrow: string; title: string; version: string; children: ReactNode }) {
  return <main className="legal-page">
    <article className="legal-doc">
      <div className="eyebrow"><span/> {eyebrow}</div>
      <h1>{title}</h1>
      <p className="legal-version">Versión vigente desde el {version}</p>
      {children}
    </article>
  </main>;
}

/** Identification block of the responsible party; shows what is configured in "Diseño del sitio → Datos legales". */
export function Responsible({ identity, phone }: { identity: LegalIdentity; phone?: string }) {
  const name = legalDisplayName(identity);
  const id = formatLegalId(identity);
  const place = [identity.legalAddress?.trim(), identity.legalCity?.trim()].filter(Boolean).join(", ");
  return <dl className="legal-identity">
    <div><dt>Nombre o razón social</dt><dd>{name || "—"}</dd></div>
    {identity.brandName && identity.brandName !== name && <div><dt>Marca</dt><dd>{identity.brandName}</dd></div>}
    {id && <div><dt>Identificación</dt><dd>{id}</dd></div>}
    {identity.legalProfession?.trim() && <div><dt>Profesión o registro</dt><dd>{identity.legalProfession.trim()}</dd></div>}
    {place && <div><dt>Domicilio</dt><dd>{place}</dd></div>}
    {identity.legalEmail?.trim() && <div><dt>Correo</dt><dd><a href={`mailto:${identity.legalEmail.trim()}`}>{identity.legalEmail.trim()}</a></dd></div>}
    {phone && <div><dt>Teléfono / WhatsApp</dt><dd>{phone}</dd></div>}
  </dl>;
}
