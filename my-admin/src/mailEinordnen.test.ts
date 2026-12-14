import { describe, expect, it } from "vitest";
import {
  formularFelder,
  htmlZuText,
  istMarkenFaelschung,
  istPrivatadresse,
  kategorie,
  spamBewertung,
  websiteFormular,
} from "../../supabase/functions/mail-eingang/einordnen";

// Aufbau wie die Mails von Gravity Forms (Text-Teil), Daten erfunden
const KONTAKT = [
  " Neue Kontaktanfrage",
  "",
  "| |",
  "| *Name* |",
  "| | Erika Beispiel |",
  "| *E-Mail* |",
  "| | Erika.Beispiel@Example.org |",
  "| *Telefon* |",
  "| | 0170 1234567 |",
  "| *Nachricht* |",
  "| | Hallo, ich hätte gern einen Termin für einen Sehtest. |",
  "| *Datenschutz* |",
  "| | Ich stimme zu, dass ... |",
].join("\n");

const ANAMNESE = [
  "| *Name* |",
  "| | Max Beispiel |",
  "| *E-Mail* |",
  "| | max@example.org |",
  "| *Telefon* |",
  "| | 0151 000000 |",
  "| *Symptome* |",
  "| | Kopfschmerzen beim Lesen |",
].join("\n");

describe("htmlZuText", () => {
  it("macht aus der Gravity-Forms-Tabelle Überschrift und Wert", () => {
    const html =
      '<table><tr bgcolor="#EAF2FA"><td colspan="2"><font style="x"><strong>Name</strong></font></td></tr>' +
      '<tr><td width="20">&nbsp;</td><td><font>Erika B&uuml;hler</font></td></tr>' +
      '<tr><td colspan="2"><strong>E-Mail</strong></td></tr>' +
      '<tr><td>&nbsp;</td><td><a href="mailto:e@x.de">e@x.de</a></td></tr></table>';
    const f = formularFelder(htmlZuText(html));
    expect(f.get("name")).toBe("Erika Bühler");
    expect(f.get("e-mail")).toBe("e@x.de");
  });
});

describe("formularFelder", () => {
  it("liest Überschrift und Wert", () => {
    const f = formularFelder(KONTAKT);
    expect(f.get("name")).toBe("Erika Beispiel");
    expect(f.get("telefon")).toBe("0170 1234567");
    expect(f.get("nachricht")).toContain("Termin");
  });
});

describe("websiteFormular", () => {
  it("erkennt die Kontaktanfrage der Website", () => {
    expect(
      websiteFormular(
        "noreply@augenoptik-ulm.de",
        "Neue Kontaktanfrage",
        KONTAKT,
      ),
    ).toEqual({
      art: "Kontaktanfrage",
      name: "Erika Beispiel",
      email: "erika.beispiel@example.org",
      telefon: "0170 1234567",
      nachricht: "Hallo, ich hätte gern einen Termin für einen Sehtest.",
    });
  });
  it("erkennt den Anamnesebogen", () => {
    const f = websiteFormular(
      "noreply@augenoptik-ulm.de",
      "Anamnesebogen Max Beispiel",
      ANAMNESE,
    );
    expect(f?.art).toBe("Anamnesebogen");
    expect(f?.email).toBe("max@example.org");
  });
  it("ignoriert andere Absender und WordPress-Hinweise", () => {
    expect(
      websiteFormular("erika@example.org", "Neue Kontaktanfrage", KONTAKT),
    ).toBeNull();
    expect(
      websiteFormular(
        "wordpress@augenoptik-ulm.de",
        "[Augenoptik Ulm] Einige Plugins wurden automatisch aktualisiert",
        "Hallo",
      ),
    ).toBeNull();
  });
});

describe("kategorie", () => {
  const basis = { betreff: "Frage", text: "Hallo", kopfzeilen: [] };
  it("Terminanfrage und Kontaktanfrage aus dem Formular", () => {
    expect(
      kategorie({
        von: "noreply@augenoptik-ulm.de",
        betreff: "Neue Kontaktanfrage",
        text: KONTAKT,
        kopfzeilen: [],
      }),
    ).toBe("Terminanfrage");
    expect(
      kategorie({
        von: "noreply@augenoptik-ulm.de",
        betreff: "Neue Kontaktanfrage",
        text: KONTAKT.replace(
          "einen Termin für einen Sehtest",
          "Infos zu Gleitsichtlinsen",
        ),
        kopfzeilen: [],
      }),
    ).toBe("Kontaktanfrage");
  });
  it("Mail von privater Adresse ist eine Anfrage", () => {
    expect(kategorie({ ...basis, von: "erika@web.de" })).toBe("Anfrage");
    expect(kategorie({ ...basis, von: "Erika@GMX.net" })).toBe("Anfrage");
    expect(kategorie({ ...basis, von: "erika@yahoo.co.uk" })).toBe("Anfrage");
  });
  it("Firmen, Verbände und Lieferanten sind keine Kundenpost", () => {
    for (const von of [
      "c.schroth@opto-orla.de",
      "presse@sehen.de",
      "gmail-noreply@google.com",
      "erika@example.org",
    ])
      expect(kategorie({ ...basis, von })).toBe("Sonstiges");
    expect(istPrivatadresse("x@t-online.de")).toBe(true);
    expect(istPrivatadresse("x@opto-orla.de")).toBe(false);
  });
  it("Newsletter an der Abmelde-Kopfzeile", () => {
    expect(
      kategorie({
        ...basis,
        von: "angebote@shop.example",
        kopfzeilen: [{ Name: "List-Unsubscribe", Value: "<mailto:x@y>" }],
      }),
    ).toBe("Newsletter");
  });
  it("automatische Mails sind Sonstiges, Kunden aber immer wichtig", () => {
    expect(kategorie({ ...basis, von: "rechnung@pricon.de" })).toBe(
      "Sonstiges",
    );
    expect(
      kategorie({
        ...basis,
        von: "x@y.de",
        kopfzeilen: [{ Name: "Auto-Submitted", Value: "auto-generated" }],
      }),
    ).toBe("Sonstiges");
    expect(
      kategorie({ ...basis, von: "rechnung@pricon.de", istKunde: true }),
    ).toBe("Anfrage");
  });
});

describe("Spam", () => {
  const k = (Name: string, Value: string) => ({ Name, Value });

  it("liest die Spam-Bewertung von Postmark", () => {
    expect(
      spamBewertung([k("X-Spam-Status", "Yes"), k("X-Spam-Score", "7.2")]),
    ).toEqual({
      spam: true,
      punkte: 7.2,
    });
    expect(
      spamBewertung([k("X-Spam-Status", "No"), k("X-Spam-Score", "1.1")]),
    ).toEqual({
      spam: false,
      punkte: 1.1,
    });
    expect(spamBewertung([k("X-Spam-Score", "5")])?.spam).toBe(true);
    expect(spamBewertung([])).toBeNull();
  });

  it("erkennt gefälschtes ELSTER, auch mit unsichtbaren Trennzeichen", () => {
    expect(
      istMarkenFaelschung(
        "jemkondracki3385b@gmx.us",
        "EL\u00adST\u00adER Gewerbesteuerzahlungsprü\u00adfstelle",
        "Ko\u00adntozug\u00adang: Serv\u00adiceh\u00adinweis",
      ),
    ).toBe(true);
    expect(istMarkenFaelschung("noreply@elster.de", "ELSTER", "Bescheid")).toBe(
      false,
    );
  });
  it("erkennt gefälschte Bank- und Paketabsender", () => {
    expect(
      istMarkenFaelschung(
        "service@mail.vr.de.v5m9.dpmr-446.de",
        "Volksbank",
        "Ihr Konto wurde gesperrt",
      ),
    ).toBe(true);
    expect(
      istMarkenFaelschung("info@vexa-shipping.com", "DHL Paket", "Zustellung"),
    ).toBe(true);
    // echte Absender und Mails ohne Markenbezug bleiben
    expect(
      istMarkenFaelschung("noreply@dhl.de", "DHL Paket", "Zustellung"),
    ).toBe(false);
    expect(
      istMarkenFaelschung("info@mail.volksbank.de", "Volksbank", null),
    ).toBe(false);
    expect(
      istMarkenFaelschung("erika@example.org", "Erika", "Frage zur Brille"),
    ).toBe(false);
  });

  it("ordnet Spam ein, bekannte Kunden aber nie", () => {
    const spam = {
      von: "a@b-c-d.xyz",
      betreff: "Gewinn",
      text: "Hallo",
      kopfzeilen: [k("X-Spam-Status", "Yes, score=9.0")],
    };
    expect(kategorie(spam)).toBe("Spam");
    expect(kategorie({ ...spam, istKunde: true })).toBe("Anfrage");
    expect(
      kategorie({
        von: "kunde@web.de",
        betreff: "Frage",
        text: "Hallo",
        kopfzeilen: [k("X-Spam-Status", "No"), k("X-Spam-Score", "0.3")],
      }),
    ).toBe("Anfrage");
  });
});
