/**
 * Il mazzo in app è solo 22 Arcani Maggiori; il modello a volte nomina Minori.
 * Sostituisce riferimenti comuni (IT/EN/ES/PT/DE/FR) con il nome canonico della carta mostrata.
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Opzionale `**` markdown ai bordi della menzione della carta. */
const B = String.raw`\*{0,2}`;

function minorArcanaPatterns(): RegExp[] {
  const itRank =
    "Asso|Due|Tre|Quattro|Cinque|Sei|Sette|Otto|Nove|Dieci|Fante|Cavaliere|Regina|Re";
  const itSuit = "Coppe|Denari|Spade|Bastoni";
  const enRank =
    "Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King|Jack";
  const enSuit = "Cups|Wands|Swords|Pentacles|Coins|Disks";
  const esRank =
    "As|Dos|Tres|Cuatro|Cinco|Seis|Siete|Ocho|Nueve|Diez|Sota|Caballo|Reina|Rey";
  const esSuit = "Oros|Copas|Espadas|Bastos";
  const ptRank =
    "Ás|As|Dois|Três|Tres|Quatro|Cinco|Seis|Sete|Oito|Nove|Dez|Valete|Cavaleiro|Rainha|Rei";
  const ptSuit = "Ouros|Copas|Espadas|Paus";
  const deRank =
    "Ass|Zwei|Drei|Vier|Fünf|Sechs|Sieben|Acht|Neun|Zehn|Bube|Ritter|Königin|König";
  const deSuit = "Kelche|Münzen|Schwerter|Stäbe";
  const frRank =
    "As|Deux|Trois|Quatre|Cinq|Six|Sept|Huit|Neuf|Dix|Valet|Cavalier|Reine|Roi";
  const frSuit = "Coupe|Coupes|Denier|Deniers|Épée|Épées|Bâton|Bâtons";

  return [
    // IT: "**Il Tre di Denari**", "il tre di denari"
    new RegExp(
      `${B}(?:Il |La |Lo |Gli |Le )?(?:${itRank})\\s+di\\s+(?:${itSuit})${B}`,
      "gi",
    ),
    // IT: "3 di Coppe"
    new RegExp(
      `${B}\\d{1,2}\\s*di\\s*(?:${itSuit})${B}`,
      "gi",
    ),
    // EN
    new RegExp(
      `${B}(?:The |the )?(?:${enRank})\\s+of\\s+(?:${enSuit})${B}`,
      "gi",
    ),
    new RegExp(
      `${B}\\d{1,2}\\s*of\\s*(?:${enSuit})${B}`,
      "gi",
    ),
    // ES
    new RegExp(
      `${B}(?:El |La |Los |Las )?(?:${esRank})\\s+de\\s+(?:${esSuit})${B}`,
      "gi",
    ),
    new RegExp(
      `${B}\\d{1,2}\\s*de\\s*(?:${esSuit})${B}`,
      "gi",
    ),
    // PT: "Três de Ouros", "Ás de Copas"
    new RegExp(
      `${B}(?:O |A )?(?:${ptRank})\\s+de\\s+(?:${ptSuit})${B}`,
      "gi",
    ),
    new RegExp(
      `${B}\\d{1,2}\\s*de\\s+(?:${ptSuit})${B}`,
      "gi",
    ),
    // DE: "Drei der Kelche", "Ass der Münzen"
    new RegExp(
      `${B}(?:Der |Die |Das )?(?:${deRank})\\s+(?:der|von)\\s+(?:${deSuit})${B}`,
      "gi",
    ),
    // FR: "Trois de Deniers", "As de Coupe", "l'As de Coupe"
    new RegExp(
      `${B}(?:L['\u2019]?|Le |La |Les )?(?:${frRank})\\s+de\\s+(?:${frSuit})${B}`,
      "gi",
    ),
  ];
}

/**
 * Sostituisce ogni match di Arcano Minore con `canonicalDisplayName`.
 */
export function replaceMinorArcanaWithDrawnCard(
  reply: string,
  canonicalDisplayName: string,
): string {
  const safe = canonicalDisplayName.trim();
  if (!safe) return reply;

  let out = reply;
  for (const re of minorArcanaPatterns()) {
    out = out.replace(re, safe);
  }

  const loose: [RegExp, string][] = [
    [/Arcani\s+Minori/gi, "Arcani Maggiori"],
    [/Minor\s+Arcana/gi, "Major Arcana"],
    [/\bArcano\s+Minore\b/gi, "Arcano Maggiore"],
    [/Arcanos\s+Menores/gi, "Arcanos Mayores"],
    [/Kleine\s+Arkana/gi, "Große Arkana"],
    [/Arcanes\s+Mineurs/gi, "Arcanes Majeurs"],
  ];
  for (const [re, rep] of loose) {
    out = out.replace(re, rep);
  }

  const esc = escapeRegex(safe);
  out = out.replace(
    new RegExp(`\\*\\*\\s*${esc}\\s*\\*\\*\\s*\\*\\*\\s*${esc}\\s*\\*\\*`, "gi"),
    `**${safe}**`,
  );

  return out;
}
