import { describe, expect, it } from "vitest";
import {
  bewertungsbitten,
  bewertungsText,
  darfGefragtWerden,
} from "./bewertungsbitten";

const heute = new Date("2026-12-10T12:00:00Z");

describe("darfGefragtWerden", () => {
  it("braucht Werbeeinwilligung und Handy oder E-Mail", () => {
    expect(darfGefragtWerden({ id: 1, Handy: "0171 1" }, heute)).toBe(false);
    expect(darfGefragtWerden({ id: 1, Werbeeinwilligung: true }, heute)).toBe(
      false,
    );
    expect(
      darfGefragtWerden(
        { id: 1, Werbeeinwilligung: true, Email: "a@b.de" },
        heute,
      ),
    ).toBe(true);
  });

  it("fragt höchstens einmal im Jahr", () => {
    const kunde = { id: 1, Werbeeinwilligung: true, Handy: "0171 1" };
    expect(
      darfGefragtWerden({ ...kunde, BewertungAngefragt: "2026-06-01" }, heute),
    ).toBe(false);
    expect(
      darfGefragtWerden({ ...kunde, BewertungAngefragt: "2025-12-01" }, heute),
    ).toBe(true);
  });
});

describe("bewertungsbitten", () => {
  it("eine Zeile pro Kunde, neueste Abholung zuerst", () => {
    const kunden = [
      { id: 1, Werbeeinwilligung: true, Handy: "0171 1" },
      { id: 2, Werbeeinwilligung: true, Email: "x@y.de" },
      { id: 3, Werbeeinwilligung: false, Handy: "0171 3" },
    ];
    const liste = bewertungsbitten(
      [
        { kunde_id: 1, Abholung: "2026-11-20T10:00:00Z" },
        { kunde_id: 1, Abholung: "2026-12-01T10:00:00Z" },
        { kunde_id: 2, Abholung: "2026-11-25T10:00:00Z" },
        { kunde_id: 3, Abholung: "2026-12-02T10:00:00Z" },
      ],
      kunden,
      heute,
    );
    expect(liste.map((b) => [b.kunde.id, b.abholung])).toEqual([
      [1, "2026-12-01T10:00:00Z"],
      [2, "2026-11-25T10:00:00Z"],
    ]);
  });
});

describe("bewertungsText", () => {
  it("Sie-Form mit Anrede und Link", () => {
    const text = bewertungsText(
      { id: 1, Anrede: "Frau", Nachname: "Müller" },
      "https://g.page/r/abc/review",
      "Augenoptik Ulm",
    );
    expect(text).toContain("Guten Tag Frau Müller,");
    expect(text).toContain("https://g.page/r/abc/review");
    expect(text).toContain("Ihr Team von Augenoptik Ulm.");
  });

  it("ohne Anrede neutral", () => {
    expect(bewertungsText({ id: 1 }, "x", "Y")).toMatch(/^Guten Tag, /);
  });
});
