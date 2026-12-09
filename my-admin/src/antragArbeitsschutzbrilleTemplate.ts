// Antrag an den Arbeitgeber auf Kostenübernahme für eine Arbeitsschutzbrille
// mit Sehstärke (Korrektionsschutzbrille nach DIN EN 166, Kategorie "Antrag
// Arbeitsschutzbrille") im Rechnungsdesign (Briefkopf und Fußzeile wie bei
// den Rechnungen an den Arbeitgeber). Automatisch übernommen: Mitarbeiter/in,
// Arbeitgeber-Anschrift (falls beim Kunden gespeichert), Gläserwerte (RA/LA)
// und voraussichtliche Kosten aus dem Auftrag. Tätigkeit, Gefährdung,
// Vorgangsnummer und alle Texte lassen sich in der Vorschau eintippen; gedruckt
// wird der Stand der Vorschau. Stempel und Unterschrift kommen aus den
// Einstellungen (nicht aus dem Repo).
import dayjs from "dayjs";
import type { DocumentMergeEntities } from "./documentTemplateEngine";
import {
  BELEG_STYLES,
  briefkopfHtml,
  escapeHtml,
  formatEuro,
  fusszeileHtml,
} from "./rechnungTemplate";
import {
  type BetriebBilder,
  betriebBilder,
  bildUrl,
} from "./betriebBilderCache";
import { text } from "./werkstattauftragTemplate";
import { arbeitgeberGlasZeile } from "./arbeitgeberRechnungTemplate";
import { KAESTCHEN_STYLES, kaestchen } from "./formularVorschlaege";

export const ANTRAG_ARBEITSSCHUTZBRILLE_KATEGORIE = "Antrag Arbeitsschutzbrille";

export type AntragArbeitsschutzbrilleDaten = {
  entities: DocumentMergeEntities;
  // Stempel/Unterschrift; ohne Angabe die privat gespeicherten Bilder
  bilder?: BetriebBilder;
};

const e = escapeHtml;

const eingabe = (wert = "", hinweis = "", klasse = "") =>
  `<span class="eingabe ${klasse}" contenteditable="true" data-hinweis="${e(hinweis)}">${e(wert)}</span>`;

const eingabeBlock = (wert = "", hinweis = "") =>
  `<div class="eingabe adressblock" contenteditable="plaintext-only" data-hinweis="${e(hinweis)}">${e(wert)}</div>`;

const arbeitgeberAnschrift = (kunde: Record<string, unknown>): string => {
  const ag = kunde.Arbeitgeber;
  if (typeof ag !== "object" || ag === null) return "";
  const x = ag as Record<string, unknown>;
  const direkt = text(x.anschrift);
  if (direkt) return direkt;
  return [x.firma, x.abteilung, x.strasse, x.ort]
    .map(text)
    .filter(Boolean)
    .join("\n");
};

export const buildAntragArbeitsschutzbrilleBodyHtml = ({
  entities,
  bilder = betriebBilder(),
}: AntragArbeitsschutzbrilleDaten): string => {
  const k: Record<string, unknown> = entities.kunde ?? {};
  const brille: Record<string, unknown> = entities.brille ?? {};
  const mitarbeiter = [k.Vorname, k.Nachname]
    .map(text)
    .filter(Boolean)
    .join(" ");
  const summe = Number(brille.Summe) || 0;
  const heute = dayjs();
  const stempel = bildUrl(bilder.stempel);
  const unterschrift = bildUrl(bilder.unterschrift);

  const anschrift = eingabeBlock(
    arbeitgeberAnschrift(k),
    "Firmenadresse hier einfügen (Firma, Abteilung, Straße, PLZ Ort)",
  );
  const werte = [
    arbeitgeberGlasZeile("RA", entities.glasRechts),
    arbeitgeberGlasZeile("LA", entities.glasLinks),
  ].filter(Boolean);

  return `
<div class="beleg">
  ${briefkopfHtml(
    k,
    [["Datum", heute.format("DD.MM.YYYY")]],
    "ANTRAG AUF ARBEITSSCHUTZBRILLE",
    anschrift,
  )}
  <div class="inhalt">
   <div class="inhalt-block">
    <p class="betreff"><b>Antrag auf Kostenübernahme für eine Arbeitsschutzbrille mit Sehstärke</b></p>
    <div class="zeile2"><span>Mitarbeiter/in: ${eingabe(mitarbeiter, "Name", "kursiv")}</span><span>Vorgangsnummer: ${eingabe("", "falls vorhanden")}</span></div>
    <p>Sehr geehrte Damen und Herren,</p>
    <p>für die oben genannte Mitarbeiterin/den oben genannten Mitarbeiter beantragen wir die Kostenübernahme für eine Arbeitsschutzbrille mit Sehstärke (Korrektionsschutzbrille nach DIN EN 166) als persönliche Schutzausrüstung.</p>
    <div class="feld"><span class="label">Tätigkeit / Arbeitsplatz:</span>${eingabe("", "z. B. Schweißarbeiten, Werkstatt, Labor", "lang")}</div>
    <div class="feld"><span class="label">Gefährdung:</span>${eingabe("", "z. B. Splitter, Funken, Chemikalien", "lang")}</div>
    <div class="feld"><span class="label">Erforderliche Korrektion:</span>
      ${werte.map((w) => `<div class="werte">${e(w)}</div>`).join("") || eingabe("", "Sehstärke", "lang")}
    </div>
    <div class="feld"><span class="label">Ausführung:</span>
      <span class="auswahl">${kaestchen(false, "box")} Gläser mit Sehstärke in Schutzfassung</span>
      <span class="auswahl">${kaestchen(false, "box")} Schutzbrille mit Sehstärke, Seitenschutz</span>
      <span class="auswahl">${kaestchen(false, "box")} Sonstiges: ${eingabe("", "Bemerkung")}</span>
    </div>
    <div class="feld"><span class="label">Voraussichtliche Kosten (inkl. MwSt.):</span>${eingabe(summe > 0 ? formatEuro(summe) : "", "Betrag", "wert")}</div>
    <p>Wir bitten um schriftliche Bestätigung der Kostenübernahme. Nach Lieferung erhalten Sie die Rechnung.</p>
    <p>Mit freundlichen Grüßen</p>
    <div class="stempelblock">${
      stempel ? `<img class="stempel" src="${stempel}" alt="" />` : ""
    }${
      unterschrift
        ? `<img class="unterschrift" src="${unterschrift}" alt="" />`
        : ""
    }</div>
   </div>
  </div>
  ${fusszeileHtml(false)}
</div>`;
};

const STYLES = `
  body { margin: 0; }
  ${BELEG_STYLES}
  ${KAESTCHEN_STYLES}
  .beleg .betreff { margin: 0 0 4mm; }
  .beleg p { margin: 0 0 3.5mm; line-height: 1.45; }
  .beleg .adressblock { white-space: pre-wrap; min-height: 5.8em; }
  .beleg .zeile2 { display: flex; justify-content: space-between; margin-bottom: 4mm; }
  .beleg .kursiv { font-style: italic; }
  .beleg .feld { margin-bottom: 3mm; }
  .beleg .feld .label { display: block; font-size: 9.5pt; color: #444; }
  .beleg .feld .eingabe.lang { display: block; width: 100%; min-height: 1.4em; border-bottom: 0.25mm solid #333; }
  .beleg .werte { font-size: 10pt; }
  .beleg .auswahl { display: flex; align-items: center; gap: 2mm; }
  .beleg .box { width: 4.6mm; height: 4.6mm; border: 0.3mm solid #333; border-radius: 0.6mm; margin: 0; }
  .beleg .stempelblock { position: relative; height: 24mm; margin-top: 3mm; }
  .beleg .stempel { position: absolute; left: 0; top: 0; width: 46mm; }
  .beleg .unterschrift { position: absolute; left: 50mm; top: 4mm; width: 34mm; }
  @page { size: A4; margin: 0; }
`;

const PREVIEW_STYLES = `<style>
  .eingabe { outline: none; background: #f3f8ff; border-radius: 2px; cursor: text; }
  .eingabe:focus { background: #e3efff; }
  .eingabe:empty::before { content: attr(data-hinweis); color: #9aa8bb; font-style: italic; }
  html { background: #eee; }
  .beleg { margin: 12px auto; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.2); }
  @media print { html { background: none; } .beleg { margin: 0; box-shadow: none; } }
</style>`;

const seite = (body: string, extra: string) => `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8" />
<title>Antrag Arbeitsschutzbrille</title>
<style>${STYLES}</style>
${extra}
</head>
<body>
${body}
</body>
</html>`;

export const buildAntragArbeitsschutzbrillePrintHtml = (
  daten: AntragArbeitsschutzbrilleDaten,
): string => seite(buildAntragArbeitsschutzbrilleBodyHtml(daten), "");

export const buildAntragArbeitsschutzbrillePreviewHtml = (
  daten: AntragArbeitsschutzbrilleDaten,
): string =>
  seite(buildAntragArbeitsschutzbrilleBodyHtml(daten), PREVIEW_STYLES);
