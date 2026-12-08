/*
 * "Bemerkung zum Glas" (glastyp.Sonstiges): Freitext wie "1.500, 100077".
 * Zusätze: Sonderanfertigungen (Sondercurve, Extra Durchmesser,
 * Mustertönung), Nylor-Fassung und Glasmaterial (Trivex, Polycarbonat,
 * Mineral).
 * Häufige Zusätze lassen sich per Auswahl an- und abhaken; sie werden mit
 * Komma an den vorhandenen Text gehängt bzw. wieder herausgenommen, der
 * übrige Text bleibt unverändert.
 */

export const GLAS_ZUSAETZE = [
  "Sondercurve",
  "Extra Durchmesser",
  "Mustertönung",
  "Nylor",
  "Trivex",
  "Polycarbonat",
  "Mineral",
] as const;

const teile = (text: string) =>
  text
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

const gleich = (a: string, b: string) =>
  a.localeCompare(b, "de", { sensitivity: "base" }) === 0;

/** Auswahl im Feld "Status" (glastyp.Bestellstatus); freie Eingabe bleibt */
export const GLASTYP_STATUS_AUSWAHL = ["noch bestellen", "bestellt"] as const;

/** Steht der Zusatz schon in der Bemerkung (Groß-/Kleinschreibung egal)? */
export const hatZusatz = (text: unknown, zusatz: string) =>
  teile(String(text ?? "")).some((t) => gleich(t, zusatz));

/** Zusatz anhängen oder, wenn schon vorhanden, herausnehmen. */
export const zusatzUmschalten = (text: unknown, zusatz: string): string => {
  const liste = teile(String(text ?? ""));
  const ohne = liste.filter((t) => !gleich(t, zusatz));
  return (ohne.length < liste.length ? ohne : [...liste, zusatz]).join(", ");
};

/*
 * Feld "Farbe" (Tönung): Auswahl aus den bisher bestellten Tönungen, die
 * häufigsten zuerst (Ansicht glas_farbe_haeufigkeit). Darunter gängige
 * Tönungen, die noch nie eingetragen wurden. Freie Eingabe bleibt möglich.
 */
export const STANDARD_TOENUNGEN = [
  "Grau 85%",
  "Braun 85%",
  "Grün 85%",
  "Grau 75%",
  "Braun 75%",
  "Grau 50%",
  "Braun 50%",
  "Grau 25%",
  "Braun 25%",
  "Grau 15%",
  "Braun 15%",
  "Grau Verlauf 85-15%",
  "Braun Verlauf 85-15%",
  "Grau Verlauf 85-40%",
  "Braun Verlauf 85-40%",
  "Grau Verlauf 85-0%",
  "Braun Verlauf 85-0%",
  "Grau Verlauf 50-10%",
  "Braun Verlauf 50-10%",
  "Grau Verlauf 25-0%",
  "Braun Verlauf 25-0%",
  "Rosé 15%",
  "Blau 15%",
  "Gelb 20%",
] as const;

export type FarbeHaeufigkeit = { Farbe: string; Anzahl: number };

// Farbwörter (auch englisch, wie sie in Herstellerbezeichnungen vorkommen).
// Grün-Grau zuerst, sonst fände "grau" darin nur Grau.
const FARBWOERTER: [RegExp, string][] = [
  [/gr(ü|ue)n[\s-]*grau|grau[\s-]*gr(ü|ue)n/i, "Grün-Grau"],
  [/grau|grey|gray/i, "Grau"],
  [/braun|brown/i, "Braun"],
  [/gr(ü|ue)n|green/i, "Grün"],
  [/blau|blue/i, "Blau"],
  [/ros[eé]|pink/i, "Rosé"],
  [/gelb|yellow/i, "Gelb"],
];

// Keine Vollfärbung/kein Verlauf, sondern Sonderprodukte (phototrop,
// polarisierend, Kanten-/Kontrastfilter usw.)
const KEINE_TOENUNG =
  /transition|photo|signature|xtractive|sensity|pol|kantenfilter|kontrast|contrast|lambda|\d\s*nm|\buv\s*\d|\buv\b|blueprotect|blueblocker|night|nacht|sport|road|drive|muster|bicolor/i;

/*
 * Eine eingetragene Farbe als einheitliche Tönung: "Grau 85%" (Vollfärbung)
 * oder "Grau Verlauf 85-20%" (Gradient). Abkürzungen und Codes (BR, F06,
 * L17 …), reine Zahlen und Sonderprodukte ergeben null.
 */
export const toenungNormal = (farbe: string): string | null => {
  const text = farbe.trim();
  if (!text || KEINE_TOENUNG.test(text)) return null;
  const farben = FARBWOERTER.filter(([re]) => re.test(text)).map(([, n]) => n);
  const name = farben[0];
  // zwei verschiedene Farben (außer Grün-Grau) = Bicolor, keine Standardtönung
  if (!name || (name !== "Grün-Grau" && farben.length > 1)) return null;
  // Brechzahl ("1,5", "1.6"), Kategorienummer ("Gradient grey 3 - …") weg
  const ohneIndex = text
    .replace(/\b1[,.]\d+\b/g, " ")
    .replace(/(gradient|grey|gray|brown|green|blue|pink)\s+\d\s*-/gi, "$1 ");
  // Zahlen direkt hinter Großbuchstaben sind Produktcodes (TR8, G15, XT2)
  const zahlen = (ohneIndex.match(/(?<![A-Z])\d+/g) ?? [])
    .map(Number)
    .filter((z) => z <= 100);
  // "VL" = Verlauf
  const verlauf =
    /verlauf|gradient|\bvl/i.test(text) ||
    /\d\s*%?\s*[-/]\s*\d/.test(ohneIndex);
  if (verlauf) {
    if (zahlen.length < 2) return null;
    const [a, b] = zahlen.slice(-2);
    return `${name} Verlauf ${Math.max(a, b)}-${Math.min(a, b)}%`;
  }
  const prozent = zahlen.at(-1);
  if (!prozent) return null;
  return `${name} ${prozent}%`;
};

/*
 * Häufig bestellte zuerst, danach noch nicht verwendete Standard-Tönungen.
 * Nur Vollfärbungen und Verläufe in einheitlicher Schreibweise; gleiche
 * Tönungen in verschiedenen Schreibweisen werden zusammengezählt.
 */
export const farbVorschlaege = (
  haeufig: FarbeHaeufigkeit[],
  max = 200,
): string[] => {
  const anzahl = new Map<string, number>();
  haeufig.forEach(({ Farbe, Anzahl }) => {
    const t = toenungNormal(Farbe);
    if (t) anzahl.set(t, (anzahl.get(t) ?? 0) + Anzahl);
  });
  const liste = [...anzahl.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))
    .slice(0, max)
    .map(([t]) => t);
  STANDARD_TOENUNGEN.forEach((f) => {
    const t = toenungNormal(f);
    if (t && !liste.includes(t)) liste.push(t);
  });
  return liste;
};
