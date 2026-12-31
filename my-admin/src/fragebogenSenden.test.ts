import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  handynummer,
  vorlagenNachricht,
} from "../../supabase/functions/fragebogen-senden/logik";
import {
  FRAGEBOGEN_PFAD,
  fragebogenStatusText,
  fragebogenText,
} from "./buchung/buchungLogik";

const anfrage = {
  id: 1,
  terminart: "Sehtest",
  Start: "2026-11-05T08:00:00+00:00",
  Ende: "2026-11-05T08:30:00+00:00",
  vorname: "Anja",
  nachname: "Muster",
  telefon: "0171 2345678",
  kunde_id: null,
};

describe("Fragebogen zum Termin", () => {
  it("liegt als eine Seite A4 bereit", async () => {
    const pdf = await PDFDocument.load(
      readFileSync(new URL(`../public${FRAGEBOGEN_PFAD}`, import.meta.url)),
    );
    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.abs(width - 595.28)).toBeLessThan(1);
    expect(Math.abs(height - 841.89)).toBeLessThan(1);
  });

  it("nennt im Text Termin und Link", () => {
    const text = fragebogenText(
      anfrage,
      "Augenoptik Ulm",
      "https://example.org/f.pdf",
    );
    expect(text).toContain("Guten Tag Anja Muster,");
    expect(text).toContain(
      "„Sehtest“ am Donnerstag, 5. November 2026 um 09:00 Uhr",
    );
    expect(text).toContain("https://example.org/f.pdf");
  });

  it("zeigt den Stand des Versands", () => {
    expect(fragebogenStatusText(anfrage)).toBe("");
    expect(
      fragebogenStatusText({
        ...anfrage,
        fragebogen_status: "fehler",
        fragebogen_fehler: "Keine Handynummer angegeben.",
      }),
    ).toContain("Keine Handynummer");
  });

  it("sendet nur an deutsche Handynummern", () => {
    expect(handynummer("0171 2345678")).toBe("491712345678");
    expect(handynummer("+49 (0)171 / 2345678")).toBe("491712345678");
    expect(handynummer("0049 171-2345678")).toBe("491712345678");
    expect(handynummer("0365 7103570")).toBeNull();
    expect(handynummer(null)).toBeNull();
  });

  it("baut die Vorlagen-Nachricht mit PDF und Namen", () => {
    const n = vorlagenNachricht(
      "491712345678",
      anfrage,
      "fragebogen_termin",
      "https://example.org/f.pdf",
    );
    expect(n.type).toBe("template");
    expect(n.template.components).toEqual([
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              link: "https://example.org/f.pdf",
              filename: "Fragebogen.pdf",
            },
          },
        ],
      },
      { type: "body", parameters: [{ type: "text", text: "Anja Muster" }] },
    ]);
  });
});
