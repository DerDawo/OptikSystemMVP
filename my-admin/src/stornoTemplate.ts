// Storno- bzw. Retourenrechnung zu einer Brillenrechnung (Tabelle
// stornorechnung): im selben Briefpapier wie die Rechnung, mit eigener
// Nummer, Verweis auf die Originalrechnung und negativen Beträgen. Die
// Originalrechnung bleibt unverändert.
import dayjs from "dayjs";
import type { DocumentMergeEntities } from "./documentTemplateEngine";
import {
  RECHNUNG_ABSENDER,
  belegSeite,
  briefkopfHtml,
  buildRechnungPositionen,
  dateiTitel,
  escapeHtml,
  formatEuro,
  fusszeileHtml,
} from "./rechnungTemplate";

export type StornoPosition = { label: string; betrag: number };

const rund = (wert: number) => Math.round(wert * 100) / 100;

/*
 * Positionen der Originalrechnung, die sich stornieren lassen (mit Betrag,
 * Rabatte als negative Zeile). Bei Kassenanteil kommt eine Zeile
 * "Anteil Krankenkasse" dazu, damit das Vollstorno genau den Betrag des
 * Kunden ergibt.
 */
export const stornierbarePositionen = (
  entities: DocumentMergeEntities,
): StornoPosition[] => {
  const positionen: StornoPosition[] = buildRechnungPositionen(entities)
    .filter((p) => p.betrag !== null && p.betrag !== 0)
    .map((p) => ({
      label: [p.label.replace(/\s*:\s*$/, ""), p.details?.[0]]
        .filter(Boolean)
        .join(" – "),
      betrag: rund(p.betrag as number),
    }));
  const kk = Number(entities.brille?.KKAnteil) || 0;
  if (kk > 0)
    positionen.push({
      label: "Anteil Krankenkasse (nicht von Ihnen gezahlt)",
      betrag: -rund(kk),
    });
  return positionen;
};

/** Ausgewählte Positionen als Stornozeilen (Beträge mit umgekehrtem Vorzeichen). */
export const stornoZeilen = (positionen: StornoPosition[]): StornoPosition[] =>
  positionen.map((p) => ({ label: p.label, betrag: rund(-p.betrag) }));

export const stornoSumme = (zeilen: StornoPosition[]): number =>
  rund(zeilen.reduce((s, z) => s + z.betrag, 0));

export type StornoDaten = {
  entities: DocumentMergeEntities;
  nummer: string;
  originalnummer: string;
  datum: string; // YYYY-MM-DD
  zeilen: StornoPosition[];
  grund?: string | null;
  vollstorno: boolean;
  mwstSatz?: number;
};

const e = escapeHtml;

export const stornoBodyHtml = ({
  entities,
  nummer,
  originalnummer,
  datum,
  zeilen,
  grund,
  vollstorno,
  mwstSatz = RECHNUNG_ABSENDER.mwstSatz,
}: StornoDaten): string => {
  const a = RECHNUNG_ABSENDER;
  const summe = stornoSumme(zeilen);
  const netto = rund(summe / (1 + mwstSatz / 100));
  const mwst = rund(summe - netto);
  const datenbox: [string, string][] = [
    ["Datum", dayjs(datum).format("DD.MM.YYYY")],
    ["Storno-Nr.", nummer],
    ["zu Rech.-Nr.", originalnummer],
    ["USt.ID.", a.ustId],
  ];
  const positionenHtml = zeilen
    .map(
      (z) => `
    <div class="position">
      <div class="zeile"><span>${e(z.label)}</span><span>${e(formatEuro(z.betrag))}</span></div>
    </div>`,
    )
    .join("");
  const hinweise = [
    grund ? `Grund: ${e(grund)}` : "",
    `Der Betrag von ${e(formatEuro(-summe))} wird Ihnen erstattet bzw. verrechnet.`,
    "Diese Stornorechnung korrigiert die oben genannte Rechnung.",
  ].filter(Boolean);

  return `
<div class="beleg">
  ${briefkopfHtml(entities.kunde, datenbox, vollstorno ? "STORNORECHNUNG" : "RECHNUNGSKORREKTUR")}
  <div class="inhalt">
   <div class="inhalt-block">
    <p class="zweck">${
      vollstorno
        ? `Stornierung der Rechnung Nr. ${e(originalnummer)} in voller Höhe`
        : `Teilstorno (Retoure) zur Rechnung Nr. ${e(originalnummer)}`
    }</p>
    ${positionenHtml}
    <div class="summenbalken"><span>Stornobetrag</span><span>${e(formatEuro(summe))}</span></div>
    <p class="mwst">Im obigen Betrag sind ${mwstSatz}% Mwst = ${e(formatEuro(mwst))} enthalten. (Nettobetrag: ${e(formatEuro(netto))})</p>
    <div class="hinweise">${hinweise.map((h) => `<div>${h}</div>`).join("")}</div>
   </div>
  </div>
  ${fusszeileHtml(false)}
</div>`;
};

export const stornoTitel = (daten: StornoDaten) =>
  dateiTitel(`Stornorechnung ${daten.nummer}`, daten.entities.kunde);

export const buildStornoPrintHtml = (daten: StornoDaten): string =>
  belegSeite(stornoTitel(daten), stornoBodyHtml(daten), false);

export const buildStornoPreviewHtml = (daten: StornoDaten): string =>
  belegSeite(stornoTitel(daten), stornoBodyHtml(daten), true);
