import { describe, expect, it } from "vitest";
import {
  buildAntragArbeitsschutzbrillePreviewHtml,
  buildAntragArbeitsschutzbrillePrintHtml,
} from "./antragArbeitsschutzbrilleTemplate";

const png = "data:image/png;base64,iVBORw0KGgo=";
const entities = {
  kunde: {
    Nachname: "Gottschalk",
    Vorname: "Dirk",
    Arbeitgeber: { anschrift: "Muster GmbH\nHauptstr. 1\n07545 Gera" },
  },
  brille: { Summe: 349.5 },
  glasRechts: { Sph: -1.5, Cyl: -0.5, A: 10 },
  glasLinks: { Sph: -1.25 },
} as never;

describe("Antrag Arbeitsschutzbrille", () => {
  const html = buildAntragArbeitsschutzbrillePrintHtml({
    entities,
    bilder: {},
  });

  it("übernimmt Mitarbeiter, Arbeitgeber und Gläserwerte", () => {
    expect(html).toContain("Dirk Gottschalk");
    expect(html).toContain("Muster GmbH");
    expect(html).toContain("RA: sph - 1,50 cyl - 0,50 A 10");
    expect(html).toContain("LA: sph - 1,25");
  });

  it("enthält Betreff und DIN EN 166", () => {
    expect(html).toContain("Antrag auf Kostenübernahme");
    expect(html).toContain("DIN EN 166");
  });

  it("bettet Stempel nur aus den Einstellungen ein", () => {
    const mit = buildAntragArbeitsschutzbrillePrintHtml({
      entities,
      bilder: { stempel: png },
    });
    expect(mit).toContain(`class="stempel" src="${png}"`);
    expect(html).not.toContain('class="stempel"');
  });

  it("hat keinen Schlusstext und keine Kosten", () => {
    expect(html).not.toContain("Voraussichtliche Kosten");
    expect(html).not.toContain("Mit freundlichen Grüßen");
    expect(html).not.toContain("Bestätigung der Kostenübernahme");
  });

  it("hat keine Fußzeile", () => {
    expect(html).not.toContain("Bankverbindung");
    expect(html).not.toContain('class="fusszeile"');
  });

  it("Vorschau ist bearbeitbar", () => {
    expect(
      buildAntragArbeitsschutzbrillePreviewHtml({ entities, bilder: {} }),
    ).toContain('contenteditable="true"');
  });
});
