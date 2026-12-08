import { describe, expect, it } from "vitest";
import {
  GLASTYP_STATUS_AUSWAHL,
  GLAS_ZUSAETZE,
  farbVorschlaege,
  hatZusatz,
  toenungNormal,
  zusatzUmschalten,
} from "./glasBemerkung";

describe("zusatzUmschalten", () => {
  it("hängt an vorhandenen Text an", () => {
    expect(zusatzUmschalten("1.500, 100077", "Sondercurve")).toBe(
      "1.500, 100077, Sondercurve",
    );
    expect(zusatzUmschalten(null, "Mustertönung")).toBe("Mustertönung");
  });

  it("nimmt einen vorhandenen Zusatz wieder heraus", () => {
    expect(zusatzUmschalten("1.500, Sondercurve, 100077", "sondercurve")).toBe(
      "1.500, 100077",
    );
    expect(zusatzUmschalten("Extra Durchmesser", "Extra Durchmesser")).toBe("");
  });
});

describe("GLAS_ZUSAETZE", () => {
  it("enthält auch Fassungsart und Glasmaterial", () => {
    expect(GLAS_ZUSAETZE).toEqual([
      "Sondercurve",
      "Extra Durchmesser",
      "Mustertönung",
      "Nylor",
      "Trivex",
      "Polycarbonat",
      "Mineral",
    ]);
    expect(zusatzUmschalten("1.500", "Trivex")).toBe("1.500, Trivex");
  });
});

describe("GLASTYP_STATUS_AUSWAHL", () => {
  it("bietet bestellt und noch bestellen an", () => {
    expect(GLASTYP_STATUS_AUSWAHL).toEqual(["noch bestellen", "bestellt"]);
  });
});

describe("hatZusatz", () => {
  it("erkennt den Zusatz unabhängig von Schreibweise und Leerzeichen", () => {
    expect(hatZusatz("1.500,  extra durchmesser ", "Extra Durchmesser")).toBe(
      true,
    );
    expect(hatZusatz("Mustertönung grau", "Mustertönung")).toBe(false);
    expect(hatZusatz(undefined, "Sondercurve")).toBe(false);
  });
});

describe("toenungNormal", () => {
  it.each([
    ["grau 85 %", "Grau 85%"],
    ["85 % Grau", "Grau 85%"],
    ["Grau 85% 1,5", "Grau 85%"],
    ["85Grau", "Grau 85%"],
    ["Braun 75 % HI / BD", "Braun 75%"],
    ["Filter Blau 12%", "Blau 12%"],
    ["Brown 2 - 25%", "Braun 25%"],
    ["grün-grau 85 %", "Grün-Grau 85%"],
    ["Rose 12", "Rosé 12%"],
    ["grau verlaufend 85%-20%", "Grau Verlauf 85-20%"],
    ["ECO braun Verlauf 85/10%", "Braun Verlauf 85-10%"],
    ["Gradient grey 3 - 75-15%", "Grau Verlauf 75-15%"],
    ["85/40 % Grauverlauf", "Grau Verlauf 85-40%"],
    ["grau 25/0", "Grau Verlauf 25-0%"],
    ["Grau 10-20", "Grau Verlauf 20-10%"],
    ["VL 85%-20% Braun", "Braun Verlauf 85-20%"],
    ["Physio G15 Grün 12", "Grün 12%"],
  ])("%s -> %s", (ein, aus) => expect(toenungNormal(ein)).toBe(aus));

  it.each([
    "BR",
    "F06",
    "L17",
    "S18",
    "85",
    "12%",
    "Grau",
    "UV420 BlueProtect",
    "Braun Transition 80%",
    "Euro Brown 480nm",
    "Braun POL 85%",
    "Kantenfilter",
    "Smaragdgrün TR8",
    "Grau 25% VL",
    "KF Nachtgelb",
    "90/40% Bicolor Braun/Rosé Verlauf",
  ])("%s -> keine Tönung", (ein) => expect(toenungNormal(ein)).toBeNull());
});

describe("farbVorschlaege", () => {
  it("nur Tönungen, Schreibweisen zusammengezählt, häufigste zuerst", () => {
    const liste = farbVorschlaege([
      { Farbe: "BR", Anzahl: 162 },
      { Farbe: "F06", Anzahl: 101 },
      { Farbe: "Braun 85%", Anzahl: 50 },
      { Farbe: "grau 85 %", Anzahl: 40 },
      { Farbe: "Grau 85", Anzahl: 30 },
    ]);
    expect(liste.slice(0, 2)).toEqual(["Grau 85%", "Braun 85%"]);
    expect(liste).not.toContain("BR");
    expect(liste.filter((f) => f === "Grau 85%")).toHaveLength(1);
    expect(liste).toContain("Braun Verlauf 85-15%");
  });

  it("ohne Daten: nur die Standard-Tönungen", () => {
    expect(farbVorschlaege([])[0]).toBe("Grau 85%");
  });
});
