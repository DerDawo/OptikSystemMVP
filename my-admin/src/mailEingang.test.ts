import { describe, expect, it } from "vitest";
import {
  absenderAnzeige,
  empfangenKurz,
  groesseText,
  sicheresMailHtml,
  vorschau,
} from "./mailEingang";

describe("absenderAnzeige", () => {
  it("zeigt Name und Adresse", () => {
    expect(absenderAnzeige({ Von: "a@b.de", Von_Name: "Anna Berg" })).toBe(
      "Anna Berg <a@b.de>",
    );
  });
  it("zeigt nur die Adresse ohne oder mit gleichem Namen", () => {
    expect(absenderAnzeige({ Von: "a@b.de", Von_Name: null })).toBe("a@b.de");
    expect(absenderAnzeige({ Von: "a@b.de", Von_Name: "a@b.de" })).toBe(
      "a@b.de",
    );
  });
});

describe("vorschau", () => {
  it("nimmt den Text und kürzt", () => {
    expect(vorschau({ Text: "Hallo\n\nWelt", Html: null })).toBe("Hallo Welt");
    expect(vorschau({ Text: "x".repeat(200), Html: null }, 10)).toBe(
      "xxxxxxxxx…",
    );
  });
  it("macht aus HTML lesbaren Text, ohne Stile", () => {
    expect(
      vorschau({
        Text: null,
        Html: "<style>p{color:red}</style><p>Guten&nbsp;Tag &amp; danke</p>",
      }),
    ).toBe("Guten Tag & danke");
  });
  it("zeigt bei Website-Formularen die Nachricht, mit Umlauten", () => {
    expect(
      vorschau({
        Quelle: "Website",
        Text: null,
        Html: "<table><tr><td><strong>Name</strong></td></tr><tr><td>Erika</td></tr><tr><td><strong>Telefon</strong></td></tr><tr><td>0731 123</td></tr><tr><td><strong>Nachricht</strong></td></tr><tr><td>Ich h&auml;tte gern einen Termin</td></tr></table>",
      }),
    ).toBe("Ich hätte gern einen Termin");
    expect(
      vorschau({
        Quelle: "Website",
        Text: "| *Name* | | | Lukas | | *Telefon* | | | 0731 5 | | *Symptome* | | | Kopfweh",
        Html: null,
      }),
    ).toBe("Symptome Kopfweh");
  });
});

describe("groesseText", () => {
  it("rechnet in B, KB, MB", () => {
    expect(groesseText(980)).toBe("980 B");
    expect(groesseText(12_300)).toBe("12 KB");
    expect(groesseText(3_565_158)).toBe("3,4 MB");
  });
});

describe("sicheresMailHtml", () => {
  it("blockt Inhalte aus dem Internet", () => {
    const html = sicheresMailHtml('<img src="https://tracker.example/p.gif">');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("img-src data:");
    expect(html).toContain('<img src="https://tracker.example/p.gif">');
  });
});

describe("empfangenKurz", () => {
  const jetzt = new Date("2026-12-07T10:00:00+01:00");
  it("zeigt heute nur die Uhrzeit, in Berliner Zeit", () => {
    expect(empfangenKurz("2026-12-07T08:12:00Z", jetzt)).toBe("09:12");
  });
  it("zeigt gestern mit Uhrzeit", () => {
    expect(empfangenKurz("2026-12-06T16:40:00Z", jetzt)).toBe("gestern 17:40");
  });
  it("zeigt ältere Tage als Datum, über ein Jahr mit Jahr", () => {
    expect(empfangenKurz("2026-12-03T10:00:00Z", jetzt)).toBe("03.12.");
    expect(empfangenKurz("2025-11-03T10:00:00Z", jetzt)).toBe("03.11.2025");
  });
});
