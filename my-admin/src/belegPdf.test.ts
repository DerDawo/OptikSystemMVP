import { afterEach, describe, expect, it, vi } from "vitest";
import { belegVersenden } from "./belegPdf";
import { openExternalMessage } from "./messaging";

vi.mock("./utils", () => ({ supabase: {} }));
vi.mock("./messaging", async (original) => ({
  ...(await original<typeof import("./messaging")>()),
  openExternalMessage: vi.fn(() => true),
}));

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const datei = new File(["%PDF"], "Rechnung-1.pdf", { type: "application/pdf" });
const nachricht = {
  an: "kunde@example.org",
  betreff: "Rechnung 1",
  text: "Guten Tag",
};

const teilenMoeglich = (userAgent = MAC, maxTouchPoints = 0) => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", {
    canShare: () => true,
    share,
    clipboard: { writeText },
    userAgent,
    maxTouchPoints,
  });
  return { writeText, share };
};

// Speichern der Datei über einen Download-Link
const herunterladenMoeglich = () => {
  const link = { click: vi.fn(), remove: vi.fn(), href: "", download: "" };
  vi.stubGlobal("document", {
    createElement: () => link,
    body: { appendChild: vi.fn() },
  });
  vi.stubGlobal("window", { setTimeout: vi.fn() });
  return link;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(openExternalMessage).mockClear();
});

describe("belegVersenden", () => {
  it("kopiert die E-Mail-Adresse vor dem Teilen in die Zwischenablage", async () => {
    const { writeText, share } = teilenMoeglich(IPHONE);
    const kopiert = vi.fn();
    const ergebnis = await belegVersenden("email", datei, nachricht, kopiert);
    expect(ergebnis).toBe("geteilt");
    expect(writeText).toHaveBeenCalledWith("kunde@example.org");
    expect(kopiert).toHaveBeenCalledWith("kunde@example.org");
    expect(writeText.mock.invocationCallOrder[0]).toBeLessThan(
      share.mock.invocationCallOrder[0],
    );
  });

  it("kopiert nichts ohne Adresse", async () => {
    const { writeText } = teilenMoeglich(IPHONE);
    const kopiert = vi.fn();
    await belegVersenden("email", datei, { ...nachricht, an: "" }, kopiert);
    expect(writeText).not.toHaveBeenCalled();
    expect(kopiert).not.toHaveBeenCalled();
  });

  it("teilt auch, wenn die Zwischenablage gesperrt ist", async () => {
    const { writeText, share } = teilenMoeglich(IPHONE);
    writeText.mockRejectedValue(new Error("NotAllowedError"));
    const kopiert = vi.fn();
    const ergebnis = await belegVersenden("email", datei, nachricht, kopiert);
    expect(ergebnis).toBe("geteilt");
    expect(share).toHaveBeenCalled();
    expect(kopiert).not.toHaveBeenCalled();
  });

  it("WhatsApp am Computer: PDF speichern und Chat öffnen (Geschäftskonto)", async () => {
    teilenMoeglich(MAC);
    const link = herunterladenMoeglich();
    const vorab = { closed: false, close: vi.fn() } as unknown as Window;
    const ergebnis = await belegVersenden(
      "whatsapp",
      datei,
      { ...nachricht, an: "0170 1234567" },
      undefined,
      vorab,
    );
    expect(ergebnis).toBe("heruntergeladen");
    expect(link.click).toHaveBeenCalled();
    expect(openExternalMessage).toHaveBeenCalledWith(
      expect.stringContaining("491701234567"),
      vorab,
    );
  });

  it("lehnt WhatsApp am Handy ab: dort wäre das private Konto angemeldet", async () => {
    const handy = teilenMoeglich(IPHONE);
    const link = herunterladenMoeglich();
    const vorab = { closed: false, close: vi.fn() } as unknown as Window;
    await expect(
      belegVersenden("whatsapp", datei, nachricht, undefined, vorab),
    ).rejects.toThrow(/Geschäftsnummer/);
    expect(handy.share).not.toHaveBeenCalled();
    expect(link.click).not.toHaveBeenCalled();
    expect(openExternalMessage).not.toHaveBeenCalled();
    expect(vorab.close).toHaveBeenCalled();
  });

  it("nutzt das beim Klick geöffnete Fenster und öffnet keinen PDF-Tab", async () => {
    teilenMoeglich(MAC);
    herunterladenMoeglich();
    const open = vi.fn();
    vi.stubGlobal("window", { setTimeout: vi.fn(), open });
    const vorab = { closed: false } as unknown as Window;
    const ergebnis = await belegVersenden(
      "email",
      datei,
      nachricht,
      undefined,
      vorab,
    );
    expect(ergebnis).toBe("heruntergeladen");
    expect(open).not.toHaveBeenCalled();
    expect(vi.mocked(openExternalMessage).mock.calls[0][1]).toBe(vorab);
  });

  it("öffnet bei E-Mail am Computer gleich die E-Mail an den Kunden", async () => {
    const { share, writeText } = teilenMoeglich(MAC);
    const link = herunterladenMoeglich();
    const kopiert = vi.fn();
    const ergebnis = await belegVersenden("email", datei, nachricht, kopiert);
    expect(ergebnis).toBe("heruntergeladen");
    expect(share).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(kopiert).not.toHaveBeenCalled();
    expect(link.download).toBe("Rechnung-1.pdf");
    // openExternalMessage öffnet daraus am Computer Gmail
    expect(openExternalMessage).toHaveBeenCalledWith(
      "mailto:kunde@example.org?subject=Rechnung%201&body=Guten%20Tag",
      undefined,
    );
  });

  it("teilt E-Mails am Handy weiter über das Teilen-Menü", async () => {
    const { share } = teilenMoeglich(IPHONE);
    expect(await belegVersenden("email", datei, nachricht)).toBe("geteilt");
    expect(share).toHaveBeenCalled();
  });
});
