import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";

vi.mock("./utils", () => ({ supabase: {} }));

const { zipsAuspacken } = await import("./opticaImport");

const zipDatei = async (eintraege: Record<string, string>, name: string) => {
  const zip = new JSZip();
  for (const [pfad, inhalt] of Object.entries(eintraege))
    zip.file(pfad, inhalt);
  return new File([await zip.generateAsync({ type: "uint8array" })], name);
};

describe("zipsAuspacken", () => {
  it("ersetzt ZIPs durch die enthaltenen PDFs ohne Ordnerpfad", async () => {
    const zip = await zipDatei(
      {
        "12597566_H/Kontoauszug_H.pdf": "%PDF-a",
        "12597566_H/Gesamt_H.pdf": "%PDF-b",
        "12597566_H/liesmich.txt": "x",
        "__MACOSX/._Gesamt_H.pdf": "y",
      },
      "OPTICA_2026-10_12597566_H.zip",
    );
    const pdf = new File(["%PDF-c"], "Anschreiben_H.pdf");

    const dateien = await zipsAuspacken([zip, pdf]);

    expect(dateien.map((d) => d.name).sort()).toEqual([
      "Anschreiben_H.pdf",
      "Gesamt_H.pdf",
      "Kontoauszug_H.pdf",
    ]);
    const konto = dateien.find((d) => d.name === "Kontoauszug_H.pdf")!;
    expect(konto.type).toBe("application/pdf");
    expect(await konto.text()).toBe("%PDF-a");
  });

  it("lässt Auswahl ohne ZIP unverändert", async () => {
    const a = new File(["1"], "a.pdf");
    const b = new File(["2"], "b.txt");
    expect(await zipsAuspacken([a, b])).toEqual([a, b]);
  });
});
