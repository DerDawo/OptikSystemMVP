// Vorauswahl-Listen für das Linsenparameter-Raster der CL-Karteikarte.
// Freie Eingabe bleibt immer möglich.

const komma = (n: number, stellen: number) =>
  n.toFixed(stellen).replace(".", ",");

const reihe = (von: number, bis: number, schritt: number, stellen: number) => {
  const out: number[] = [];
  const n = Math.round((bis - von) / schritt);
  for (let i = 0; i <= n; i++)
    out.push(Math.round((von + i * schritt) * 1000) / 1000);
  return out.map((v) => ({ v, s: stellen }));
};

const mitVorzeichen = (v: number, s: number) =>
  v > 0 ? `+${komma(v, s)}` : komma(v, s);

// Sph: +8,00 … −12,00 (0,25er Schritte), häufige Werte zuerst nicht nötig
export const SPH_VORSCHLAEGE = reihe(8, -12, -0.25, 2).map(({ v, s }) =>
  mitVorzeichen(v, s),
);
export const CYL_VORSCHLAEGE = reihe(-0.25, -4, -0.25, 2).map(({ v, s }) =>
  komma(v, s),
);
export const ACHSE_VORSCHLAEGE = reihe(0, 180, 5, 0).map(({ v }) => String(v));
export const ADD_VORSCHLAEGE = reihe(0.75, 3, 0.25, 2).map(({ v, s }) =>
  mitVorzeichen(v, s),
);
export const VIS_VORSCHLAEGE = [
  "0,3",
  "0,4",
  "0,5",
  "0,6",
  "0,7",
  "0,8",
  "0,9",
  "1,0",
  "1,25",
  "1,6",
  "2,0",
];
export const BC_VORSCHLAEGE = reihe(7.8, 9.2, 0.1, 1).map(({ v, s }) =>
  komma(v, s),
);
export const DM_VORSCHLAEGE = reihe(13, 15, 0.1, 1).map(({ v, s }) =>
  komma(v, s),
);
export const LINSENTYP_VORSCHLAEGE = [
  "Tageslinse",
  "2-Wochenlinse",
  "Monatslinse",
  "Jahreslinse",
  "Monatslinse - Eye 2",
  "Daylis",
  "Multi Day",
  "Total one",
  "Biofinity",
  "Biofinity toric",
  "Air Optix plus HydraGlyde",
  "Air Optix for Astigmatism",
  "Air Optix Night & Day",
  "DAILIES TOTAL1",
  "DAILIES AquaComfort Plus",
  "B&L Ultra",
  "Proclear",
  "Purevision 2HD",
  "Multifocal",
  "Formstabil",
];
export const LIEFERANT_VORSCHLAEGE = [
  "CooperVision",
  "Alcon",
  "Ciba Vision",
  "Bausch & Lomb",
  "Menicon",
  "Wöhlk",
  "Appenzeller",
  "Techlens",
  "BPC",
  "Poschmann & Neef",
];
export const BETRAG_VORSCHLAEGE = [
  "19,00",
  "49,90",
  "16,90",
  "19,90",
  "24,90",
  "29,90",
];
// Feste Preise der Zusatzleistungen (werden beim Auswählen eingetragen)
export const ZUSATZLEISTUNG_PREISE: Record<string, number> = {
  Anpasslinsen: 19,
  Anpassung: 49.9,
  Refraktion: 16.9,
};

// Preis zur Bezeichnung; "Anpassung (Keratografie, Tränenfilmanalyse)" gilt
// wie "Anpassung"
export const zusatzleistungPreis = (
  bezeichnung: string,
): number | undefined => {
  const name = bezeichnung.trim();
  if (name in ZUSATZLEISTUNG_PREISE) return ZUSATZLEISTUNG_PREISE[name];
  return /^Anpassung\s*\(/.test(name)
    ? ZUSATZLEISTUNG_PREISE.Anpassung
    : undefined;
};
