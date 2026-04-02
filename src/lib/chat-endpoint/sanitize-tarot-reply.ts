import { allUniqueCardDisplayNames } from "@/lib/tarotCardLocaleNames";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Toglie `**nome**` o `*nome*` solo se `nome` è un Arcano Maggiore noto (tabella 6 lingue).
 * Così spariscono i puntini/asterischi intorno a «Il Sole» ecc. senza togliere altro grassetto generico.
 */
function stripMarkdownAroundKnownCardNames(text: string): string {
  let out = text;
  for (const name of allUniqueCardDisplayNames()) {
    if (!name.trim()) continue;
    const esc = escapeRegex(name);
    out = out.replace(new RegExp(`\\*\\*\\s*${esc}\\s*\\*\\*`, "gi"), name);
    out = out.replace(new RegExp(`\\*\\s*${esc}\\s*\\*`, "gi"), name);
  }
  return out;
}

/**
 * Rimuove rubriche tipo report (Carta estratta, Significato, Hook…) che il modello
 * a volte emette nonostante il system prompt.
 * Per etichette come Significato / Collegamento / Hook toglie solo il prefisso e lascia il testo sulla stessa riga.
 */
export function sanitizeTarotAssistantReply(raw: string): string {
  let t = raw.replace(/\r\n/g, "\n");

  // Righe intere: inventario carta (nome/immagine sono già in UI; didascalia lato client).
  const fullLineRemove: RegExp[] = [
    /^\s*\d+\.\s*\*?\*?Carta estratta\*?\*?\s*:.*$/gim,
    /^\s*\*?\*?Carta estratta\*?\*?\s*:.*$/gim,
    /^\s*\d+\.\s*\*?\*?Extracted card\*?\*?\s*:.*$/gim,
    /^\s*\*?\*?Extracted card\*?\*?\s*:.*$/gim,
    /^\s*\d+\.\s*\*?\*?Carta extra[ií]da\*?\*?\s*:.*$/gim,
    /^\s*\*?\*?Carta extra[ií]da\*?\*?\s*:.*$/gim,
  ];
  for (const re of fullLineRemove) {
    t = t.replace(re, "");
  }

  // Solo prefisso: lascia il testo dopo i due punti (come per Hook / Significato).
  const stripLabelOnly: [RegExp, string][] = [
    [/^\s*\d+\.\s*\*?\*?Significato\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Significato\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Meaning\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Meaning\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Significado\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Significado\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Hook[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Hook[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Gancio[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Gancio[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Collegamento[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Collegamento[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Mini consiglio[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Mini consiglio[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Link to your life\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Link to your life\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Practical tip\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Practical tip\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Conexi[oó]n[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Conexi[oó]n[^:]*\*?\*?\s*:\s*/gim, ""],
    [/^\s*\d+\.\s*\*?\*?Consejo pr[aá]ctico\*?\*?\s*:\s*/gim, ""],
    [/^\s*\*?\*?Consejo pr[aá]ctico\*?\*?\s*:\s*/gim, ""],
  ];
  for (const [re, rep] of stripLabelOnly) {
    t = t.replace(re, rep);
  }

  // Rimuovi righe vuote solo numerate tipo "2." o "3."
  t = t.replace(/^\s*\d+\.\s*$/gm, "");

  t = t
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n");
  t = t.replace(/\n{3,}/g, "\n\n").trim();

  t = stripMarkdownAroundKnownCardNames(t);

  return t;
}
