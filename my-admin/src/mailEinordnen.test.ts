import { describe, expect, it } from "vitest";
import {
  formularFelder,
  htmlZuText,
  kategorie,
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
  it("persönliche Mail ist eine Anfrage", () => {
    expect(kategorie({ ...basis, von: "erika@example.org" })).toBe("Anfrage");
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
