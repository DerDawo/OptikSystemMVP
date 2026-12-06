import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  darfAutomatischAntworten,
  kiEingabe,
  leseKiAntwort,
  leseWebhook,
  signaturGueltig,
  type KiAntwort,
} from "../../supabase/functions/whatsapp-agent/logik";

const webhook = {
  object: "whatsapp_business_account",
  entry: [
    {
      changes: [
        {
          field: "messages",
          value: {
            contacts: [{ wa_id: "491701234567", profile: { name: "Anna" } }],
            messages: [
              {
                id: "wamid.1",
                from: "491701234567",
                type: "text",
                text: { body: " Ist meine Brille fertig? " },
              },
              {
                id: "wamid.2",
                from: "491701234567",
                type: "image",
                image: { caption: "Kratzer" },
              },
            ],
            statuses: [{ id: "wamid.0", status: "read" }],
          },
        },
        {
          field: "smb_message_echoes",
          value: {
            message_echoes: [
              {
                id: "wamid.3",
                from: "4936571035700",
                to: "491701234567",
                type: "text",
                text: { body: "Ja, liegt bereit." },
              },
            ],
          },
        },
      ],
    },
  ],
};

describe("WhatsApp-Assistent", () => {
  it("liest Nachrichten, Medien und Echos aus dem Webhook", () => {
    const { eingang, echos } = leseWebhook(webhook);
    expect(eingang).toEqual([
      {
        wa_id: "wamid.1",
        nummer: "491701234567",
        profilname: "Anna",
        text: "Ist meine Brille fertig?",
        typ: "text",
      },
      {
        wa_id: "wamid.2",
        nummer: "491701234567",
        profilname: "Anna",
        text: "[Bild] Kratzer",
        typ: "image",
      },
    ]);
    expect(echos).toEqual([
      {
        wa_id: "wamid.3",
        nummer: "491701234567",
        text: "Ja, liegt bereit.",
        typ: "text",
      },
    ]);
  });

  it("ignoriert reine Statusmeldungen und Unsinn", () => {
    expect(leseWebhook({})).toEqual({ eingang: [], echos: [] });
    expect(leseWebhook(null)).toEqual({ eingang: [], echos: [] });
  });

  it("prüft die KI-Antwort", () => {
    expect(
      leseKiAntwort(
        '{"kategorie":"oeffnungszeiten","antwort":" Heute bis 17 Uhr. ","sicher":true,"dringend":false}',
      ),
    ).toEqual({
      kategorie: "oeffnungszeiten",
      antwort: "Heute bis 17 Uhr.",
      sicher: true,
      dringend: false,
    });
    expect(leseKiAntwort('{"kategorie":"preis","antwort":"x"}')).toBeNull();
    expect(
      leseKiAntwort('{"kategorie":"termin","antwort":"  ","sicher":true}'),
    ).toBeNull();
    expect(leseKiAntwort("kein json")).toBeNull();
  });

  it("antwortet nur bei einfachen, sicheren Fragen automatisch", () => {
    const ki = (k: Partial<KiAntwort>): KiAntwort => ({
      kategorie: "oeffnungszeiten",
      antwort: "…",
      sicher: true,
      dringend: false,
      ...k,
    });
    const an = { autoAn: true, kundeBekannt: false, auftraegeGefunden: false };
    expect(darfAutomatischAntworten(ki({}), an)).toBe(true);
    expect(darfAutomatischAntworten(ki({}), { ...an, autoAn: false })).toBe(
      false,
    );
    expect(darfAutomatischAntworten(ki({ sicher: false }), an)).toBe(false);
    expect(darfAutomatischAntworten(ki({ kategorie: "termin" }), an)).toBe(
      false,
    );
    expect(
      darfAutomatischAntworten(
        ki({ kategorie: "notfall", dringend: true }),
        an,
      ),
    ).toBe(false);
    // Auftragsstatus nur bei erkannter Nummer und gefundenen Aufträgen
    expect(
      darfAutomatischAntworten(ki({ kategorie: "auftragsstatus" }), an),
    ).toBe(false);
    expect(
      darfAutomatischAntworten(ki({ kategorie: "auftragsstatus" }), {
        ...an,
        kundeBekannt: true,
        auftraegeGefunden: true,
      }),
    ).toBe(true);
  });

  it("prüft die Signatur von Meta", async () => {
    const body = JSON.stringify(webhook);
    const sig =
      "sha256=" + createHmac("sha256", "geheim").update(body).digest("hex");
    expect(await signaturGueltig(sig, body, "geheim")).toBe(true);
    expect(await signaturGueltig(sig, body + " ", "geheim")).toBe(false);
    expect(await signaturGueltig(sig, body, "anders")).toBe(false);
    expect(await signaturGueltig(null, body, "geheim")).toBe(false);
    expect(await signaturGueltig(sig, body, "")).toBe(false);
  });

  it("baut den Kontext mit Verlauf", () => {
    const t = kiEingabe({
      jetzt: "Montag",
      oeffnung: { text: "Wir haben geöffnet.", woche: "Mo 9–17" },
      wissen: [],
      auftrag: null,
      verlauf: [
        { richtung: "ein", text: "Hallo" },
        { richtung: "aus", text: "Guten Tag" },
      ],
    });
    expect(t).toContain("Öffnungsstatus: Wir haben geöffnet.");
    expect(t).toContain("nicht anhand der Nummer erkannt");
    expect(t.endsWith("Kunde: Hallo\nWir: Guten Tag")).toBe(true);
  });
});
