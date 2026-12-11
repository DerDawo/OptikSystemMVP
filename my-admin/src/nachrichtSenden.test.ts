import { afterEach, describe, expect, it, vi } from "vitest";

const { insert, invoke } = vi.hoisted(() => ({
  insert: vi.fn().mockResolvedValue({ error: null }),
  invoke: vi.fn(),
}));
vi.mock("./utils", () => ({
  supabase: { from: () => ({ insert }), functions: { invoke } },
}));

import { istWhatsappLink, openExternalMessage } from "./messaging";
import {
  WHATSAPP_NICHT_EINGERICHTET,
  protokollZeile,
  sendeNachricht,
} from "./nachrichtSenden";
import { statusText, vonText } from "./nachrichtProtokoll";

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";

const umgebung = (userAgent = MAC) => {
  const open = vi.fn(() => ({}));
  const ort = { href: "" };
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 0 });
  vi.stubGlobal("window", { open, location: ort });
  return { open, ort };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  insert.mockClear();
  invoke.mockReset();
});

describe("nie das private WhatsApp", () => {
  it("erkennt WhatsApp-Links", () => {
    expect(istWhatsappLink("https://wa.me/491701234567?text=Hallo")).toBe(true);
    expect(istWhatsappLink("https://web.whatsapp.com/send?phone=49170")).toBe(
      true,
    );
    expect(istWhatsappLink("https://api.whatsapp.com/send?phone=49")).toBe(
      true,
    );
    expect(istWhatsappLink("whatsapp://send?phone=49")).toBe(true);
    expect(istWhatsappLink("sms:+491701234567?body=x")).toBe(false);
    expect(istWhatsappLink("https://mail.google.com/mail/")).toBe(false);
  });

  it("Mac: WhatsApp Web (Business-Konto) im festen Tab, kein wa.me", () => {
    const { open, ort } = umgebung();
    expect(openExternalMessage("https://wa.me/491701234567?text=Hallo")).toBe(
      false,
    );
    expect(open).toHaveBeenCalledWith(
      "https://web.whatsapp.com/send?phone=491701234567&text=Hallo",
      "unicorn-whatsapp",
    );
    expect(ort.href).toBe("");
  });

  it("Handy: openExternalMessage öffnet keinen WhatsApp-Link", () => {
    const { open, ort } = umgebung(IPHONE);
    const vorab = { closed: false, close: vi.fn() } as unknown as Window;
    expect(
      openExternalMessage("https://wa.me/491701234567?text=Hallo", vorab),
    ).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(ort.href).toBe("");
    expect(vorab.close).toHaveBeenCalled();
  });

  it("Handy ohne Geschäftsnummer: Fehler, nichts geöffnet, nichts gesendet", async () => {
    const { open, ort } = umgebung(IPHONE);
    const e = await sendeNachricht({
      kanal: "whatsapp",
      an: "0170 1234567",
      text: "Hallo",
      kundeId: 5,
    });
    expect(e).toEqual({
      ok: false,
      status: "fehler",
      fehler: WHATSAPP_NICHT_EINGERICHTET,
    });
    expect(open).not.toHaveBeenCalled();
    expect(ort.href).toBe("");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("WhatsApp mit Geschäftsnummer: über die Business API, protokolliert", async () => {
    vi.stubEnv("VITE_WHATSAPP_CLOUD_API", "true");
    const { open } = umgebung();
    invoke.mockResolvedValue({ error: null });
    const e = await sendeNachricht({
      kanal: "whatsapp",
      an: "0170 1234567",
      text: "Hallo",
      kundeId: 5,
    });
    expect(e.ok).toBe(true);
    expect(invoke).toHaveBeenCalledWith("send-whatsapp", {
      body: { to: "491701234567", message: "Hallo" },
    });
    expect(open).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ kanal: "whatsapp", status: "gesendet" }),
      ),
    );
  });
});

describe("SMS und Protokoll", () => {
  it("SMS öffnet die SMS-App und wird protokolliert", async () => {
    const { ort } = umgebung();
    const e = await sendeNachricht({
      kanal: "sms",
      an: "0170 1234567",
      text: "Ihre Brille ist fertig.",
      kundeId: "7",
      anlass: "Heute zu tun",
    });
    expect(e).toEqual({ ok: true, status: "an_app_uebergeben" });
    expect(ort.href).toBe(
      "sms:+491701234567?body=Ihre%20Brille%20ist%20fertig.",
    );
    await vi.waitFor(() =>
      expect(insert).toHaveBeenCalledWith({
        kunde_id: 7,
        kanal: "sms",
        an: "+491701234567",
        betreff: null,
        text: "Ihre Brille ist fertig.",
        anlass: "Heute zu tun",
        status: "an_app_uebergeben",
        fehler: null,
      }),
    );
  });

  it("Protokoll-Zeile: E-Mail klein, geheimer Text ersetzt, ohne Kunde", () => {
    expect(
      protokollZeile(
        {
          kanal: "email",
          an: " Kunde@Example.DE ",
          betreff: "  ",
          text: "Link: https://geheim",
          protokollText: "Link: [Zugangslink]",
          kundeId: null,
        },
        "an_app_uebergeben",
      ),
    ).toMatchObject({
      kunde_id: null,
      an: "kunde@example.de",
      betreff: null,
      text: "Link: [Zugangslink]",
    });
  });

  it("Beschriftungen im Kundenprotokoll", () => {
    expect(statusText({ status: "an_app_uebergeben", kanal: "sms" })).toBe(
      "an SMS-App übergeben",
    );
    expect(statusText({ status: "an_app_uebergeben", kanal: "email" })).toBe(
      "an E-Mail übergeben",
    );
    expect(statusText({ status: "gelesen", kanal: "whatsapp" })).toBe(
      "gelesen",
    );
    expect(vonText("robert@example.org")).toBe("robert");
    expect(vonText("System")).toBe("System");
  });
});
