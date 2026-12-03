// Turns the free-text description an administrator types (headline, a question,
// paragraphs, short feature lines, price, contact) into structured blocks the PDF
// can lay out. Nothing is invented: every block is a line of the original text.

export type DescriptionLayout = {
  headline: string | null;
  questions: string[];
  paragraphs: string[];
  features: string[];
  price: string | null;
  /** "Valor de administración: $120.000" and similar monthly fees. */
  adminFee: string | null;
};

// The PDF uses the standard Helvetica font (WinAnsi). Emojis, pictographs and
// other symbols outside that set are drawn as overlapping garbage, so they are
// removed. Common typographic characters are mapped to safe equivalents.
const WIN_ANSI_EXTRAS = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const REPLACEMENTS: Record<string, string> = { "✓": "", "✔": "", "✅": "", "➡": "", "→": "", "►": "", "▪": "", "●": "", "★": "", "☆": "", " ": " " };

export function sanitizePdfText(text: string) {
  let output = "";
  for (const char of text.normalize("NFC")) {
    if (char in REPLACEMENTS) { output += REPLACEMENTS[char]; continue; }
    const code = char.codePointAt(0) ?? 0;
    if (char === "\n" || char === "\t" || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRAS.has(char)) output += char;
    // Everything else (emoji, variation selectors, ZWJ, keycaps, arrows, CJK…) is dropped.
  }
  // WhatsApp-style emphasis markers (*bold*, _italic_) are not shown literally.
  return output.replace(/(^|\s)[*_]+|[*_]+(?=\s|$)/gm, "$1").replace(/[ \t]{2,}/g, " ").replace(/ +\n/g, "\n");
}

const isUpperHeadline = (line: string) => line.length <= 110 && /[A-ZÁÉÍÓÚÑ]{3}/.test(line) && line === line.toUpperCase();
const isAdminFee = (line: string) => /administraci[oó]n/i.test(line) && /\$\s?\d|\d{2,3}\.\d{3}/.test(line) && line.length <= 120;
const isPrice = (line: string) => /^(precio|valor)\b|\$\s?\d/i.test(line) && line.length <= 120;
// Contact lines are replaced by the report's own call to action.
const isContact = (line: string) => /escr[ií]beme|ll[aá]mame|cont[aá]ct(ame|anos|o)|whatsapp|\b3\d{9}\b|\+57/i.test(line);
const wordCount = (line: string) => line.split(/\s+/).filter(Boolean).length;
// Short lines (with or without a final period) read as feature bullets.
const isFeature = (line: string) => line.length <= 70 && wordCount(line) <= 9 && !/[!?]$/.test(line) && (line.match(/\./g)?.length ?? 0) <= 1;
// Bare restatements of the facts row (área, habitaciones, baños, estrato) add nothing.
const restatesFact = (line: string) => /^\d+([.,]\d+)?\s*(m2|m²|mts2?|metros( cuadrados)?|habitaci[oó]n(es)?|alcobas?|ba[nñ]os?)$/i.test(line) || /^estrato\s*\d$/i.test(line);

function sentenceCase(line: string) {
  if (line !== line.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]{4}/.test(line)) return line;
  const lower = line.toLocaleLowerCase("es-CO");
  return lower.charAt(0).toLocaleUpperCase("es-CO") + lower.slice(1);
}

const cleanFeature = (line: string) => sentenceCase(line.replace(/\s*\|\s*/g, " · ").replace(/\.$/, "").trim());

export function layoutDescription(text: string | null | undefined): DescriptionLayout {
  const layout: DescriptionLayout = { headline: null, questions: [], paragraphs: [], features: [], price: null, adminFee: null };
  if (!text?.trim()) return layout;
  const lines = sanitizePdfText(text).replace(/\r/g, "").split("\n")
    .map(line => line.replace(/^[\s•·\-–—*>]+/, "").replace(/^\d+[.)]\s+(?=\D)/, "").trim())
    .filter(line => /[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/.test(line));

  // A single block of prose: split into readable paragraphs of ~2 sentences.
  if (lines.length === 1) {
    const sentences = lines[0].match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(sentence => sentence.trim()) || [lines[0]];
    for (let index = 0; index < sentences.length; index += 2) layout.paragraphs.push(sentences.slice(index, index + 2).join(" "));
    return layout;
  }

  lines.forEach((line, index) => {
    if (index === 0 && isUpperHeadline(line)) layout.headline = line.replace(/[.!]+$/, "");
    else if (isContact(line)) return;
    else if (isAdminFee(line)) layout.adminFee = line.replace(/\.$/, "");
    else if (isPrice(line)) layout.price = line;
    else if (line.startsWith("¿")) layout.questions.push(line);
    else if (isFeature(line)) { const feature = cleanFeature(line); if (!restatesFact(feature)) layout.features.push(feature); }
    else layout.paragraphs.push(sentenceCase(line));
  });
  return layout;
}

/** Reads a peso amount such as "$535’000.000", "$ 120.000" or "$1.250.000,00". */
export function parsePesoAmount(line: string | null | undefined): number | null {
  const match = line?.match(/\$\s*([\d.,’' ]{3,})/);
  if (!match) return null;
  const digits = match[1].trim().replace(/[.,]\d{2}$/, "").replace(/\D/g, "");
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
}
