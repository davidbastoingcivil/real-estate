/** Version of the privacy policy and terms; stored with every consent (leads.consent_version). */
export const LEGAL_VERSION = "2026-12-23";
export const LEGAL_VERSION_LABEL = "23 de diciembre de 2026";

const ID_LABELS: Record<string, string> = { NIT: "NIT", CC: "C.C.", CE: "C.E.", PAS: "Pasaporte" };

export type LegalIdentity = {
  brandName?: string; legalName?: string; legalIdType?: string; legalId?: string;
  legalAddress?: string; legalCity?: string; legalEmail?: string; legalProfession?: string;
};

/** "C.C. 12345678" / "NIT 900123456-7"; empty when the number is missing. */
export function formatLegalId(identity: LegalIdentity) {
  const id = identity.legalId?.trim();
  if (!id) return "";
  return `${ID_LABELS[identity.legalIdType || "NIT"] ?? identity.legalIdType} ${id}`;
}

/** DIAN check digit (dígito de verificación) for a NIT or a cédula used as NIT. */
export function nitCheckDigit(base: string) {
  const digits = base.replace(/\D/g, "");
  const weights = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  if (!digits || digits.length > weights.length) return null;
  const sum = [...digits].reverse().reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
  const rest = sum % 11;
  return rest < 2 ? rest : 11 - rest;
}

export function legalDisplayName(identity: LegalIdentity) {
  return identity.legalName?.trim() || identity.brandName?.trim() || "";
}
