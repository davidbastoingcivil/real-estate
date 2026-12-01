// Turns the free-text description an administrator types (headline, a question,
// paragraphs, short feature lines, price, contact) into structured blocks the PDF
// can lay out. Nothing is invented: every block is a line of the original text.

export type DescriptionLayout = {
  headline: string | null;
  questions: string[];
  paragraphs: string[];
  features: string[];
  price: string | null;
};

const isUpperHeadline = (line: string) => line.length <= 90 && /[A-ZÁÉÍÓÚÑ]/.test(line) && line === line.toUpperCase();
const isPrice = (line: string) => /^precio\b|^valor\b|\$\s?\d/i.test(line) && line.length <= 120;
// Contact lines are replaced by the report's own call to action.
const isContact = (line: string) => /escr[ií]beme|ll[aá]mame|cont[aá]ct(ame|anos)|whatsapp|\b3\d{9}\b/i.test(line);
const isFeature = (line: string) => line.length <= 70 && !/[.!?]$/.test(line);

export function layoutDescription(text: string | null | undefined): DescriptionLayout {
  const layout: DescriptionLayout = { headline: null, questions: [], paragraphs: [], features: [], price: null };
  if (!text?.trim()) return layout;
  const lines = text.replace(/\r/g, "").split("\n").map(line => line.replace(/^[\s•·\-–*✓✔]+/, "").trim()).filter(Boolean);

  // A single block of prose: split into readable paragraphs of ~2 sentences.
  if (lines.length === 1) {
    const sentences = lines[0].match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(sentence => sentence.trim()) || [lines[0]];
    for (let index = 0; index < sentences.length; index += 2) layout.paragraphs.push(sentences.slice(index, index + 2).join(" "));
    return layout;
  }

  lines.forEach((line, index) => {
    if (index === 0 && isUpperHeadline(line)) layout.headline = line;
    else if (isContact(line)) return;
    else if (isPrice(line)) layout.price = line;
    else if (line.startsWith("¿")) layout.questions.push(line);
    else if (isFeature(line)) layout.features.push(line.replace(/\s*\|\s*/g, " · "));
    else layout.paragraphs.push(line);
  });
  return layout;
}
