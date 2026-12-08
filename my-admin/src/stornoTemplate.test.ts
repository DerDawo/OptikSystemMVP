import { describe, expect, it } from "vitest";
import type { DocumentMergeEntities } from "./documentTemplateEngine";
import {
  stornierbarePositionen,
  stornoBodyHtml,
  stornoSumme,
  stornoZeilen,
} from "./stornoTemplate";

// erfundene Daten
const ENTITIES: DocumentMergeEntities = {
  kunde: { Anrede: "Herr", Vorname: "Max", Nachname: "Beispiel" },
  brille: { id: 42, Rechnungsnummer: "114400", Summe: 329.3 },
  glasRechts: { Sph: 0.25, Betrag: 159.9 },
  glasLinks: { Sph: 0, Betrag: 159.9 },
  glastyp: { Bezeichnung: "RS28" },
  zusatzleistungen: [{ Bezeichnung: "Glaseinschliff", Betrag: 26.9 }],
};

describe("stornierbarePositionen", () => {
  it("nur Positionen mit Betrag (eigenes Gestell fällt weg)", () => {
    const p = stornierbarePositionen(ENTITIES);
    expect(p.map((x) => x.betrag)).toEqual([159.9, 159.9, 26.9]);
    expect(p[0].label).toBe("Glas rechts – RS28");
  });

  it("Rabatt und Kassenanteil als negative Zeilen", () => {
    const p = stornierbarePositionen({
      ...ENTITIES,
      brille: { ...ENTITIES.brille, RabattProzent: 10, KKAnteil: 50 },
    });
    expect(p.at(-2)?.betrag).toBe(-31.98);
    expect(p.at(-1)).toEqual({
      label: "Anteil Krankenkasse (nicht von Ihnen gezahlt)",
      betrag: -50,
    });
  });
});

describe("Stornozeilen und Summe", () => {
  it("Vollstorno ergibt den negativen Betrag des Kunden", () => {
    const p = stornierbarePositionen({
      ...ENTITIES,
      brille: { ...ENTITIES.brille, KKAnteil: 50 },
    });
    const zeilen = stornoZeilen(p);
    expect(zeilen[0].betrag).toBe(-159.9);
    // 159,90 + 159,90 + 26,90 - 50 Kassenanteil
    expect(stornoSumme(zeilen)).toBe(-296.7);
  });
});

describe("stornoBodyHtml", () => {
  const zeilen = stornoZeilen(stornierbarePositionen(ENTITIES).slice(1, 2));
  const html = stornoBodyHtml({
    entities: ENTITIES,
    nummer: "115010",
    originalnummer: "114400",
    datum: "2026-12-02",
    zeilen,
    grund: "Glas links zurück",
    vollstorno: false,
  });

  it("verweist auf die Originalrechnung und zeigt den Stornobetrag", () => {
    expect(html).toContain("RECHNUNGSKORREKTUR");
    expect(html).toContain("Teilstorno (Retoure) zur Rechnung Nr. 114400");
    expect(html).toContain("115010");
    expect(html).toContain("-159,90 EUR");
    expect(html).toContain("Grund: Glas links zurück");
    expect(html).toContain("02.12.2026");
  });

  it("Vollstorno heißt Stornorechnung", () => {
    expect(
      stornoBodyHtml({
        entities: ENTITIES,
        nummer: "1",
        originalnummer: "114400",
        datum: "2026-12-02",
        zeilen,
        vollstorno: true,
      }),
    ).toContain("STORNORECHNUNG");
  });
});
