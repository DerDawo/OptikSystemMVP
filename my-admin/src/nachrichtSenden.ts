// Nachricht an einen Kunden senden und im Kundenprotokoll (kunde_nachricht)
// festhalten. Gemeinsamer Weg für alle Knöpfe (SMS, E-Mail, WhatsApp):
//
// - SMS und E-Mail: öffnet die SMS-App bzw. Gmail/das Mail-Programm mit dem
//   fertigen Text (Status "an_app_uebergeben").
// - WhatsApp: nur über die Geschäftsnummer (Edge Function send-whatsapp),
//   und nur, wenn sie eingerichtet ist. Nie über die WhatsApp-App bzw.
//   WhatsApp Web, die am Mac mit dem privaten Konto angemeldet wäre.
//
// Das Protokollieren darf das Senden nie aufhalten: Fehler dabei landen nur
// in der Konsole.
import { supabase } from "./utils";
import {
  MessageChannel,
  buildExternalMessageUrl,
  normalizePhoneNumberForSms,
  openExternalMessage,
  sendMessage,
  whatsappBusinessAktiv,
  whatsappCloudAktiv,
  whatsappLinkAktiv,
} from "./messaging";

export type NachrichtStatus =
  | "an_app_uebergeben"
  | "gesendet"
  | "zugestellt"
  | "gelesen"
  | "fehler";

export type NachrichtAuftrag = {
  kanal: MessageChannel;
  an: string;
  text: string;
  betreff?: string;
  kundeId?: number | string | null;
  // kurzer Anlass für das Protokoll, z. B. "Brille abholbereit"
  anlass?: string;
  // abweichender Text fürs Protokoll, z. B. ohne geheimen Zugangslink
  protokollText?: string;
  // schon beim Klick geöffnetes Fenster (siehe openExternalMessage)
  vorab?: Window | null;
};

export type NachrichtErgebnis = {
  ok: boolean;
  status: NachrichtStatus;
  fehler?: string;
};

export const WHATSAPP_NICHT_EINGERICHTET =
  "WhatsApp geht nur über die Geschäftsnummer, und die ist noch nicht eingerichtet. Bitte per SMS oder E-Mail senden.";

/** Empfänger fürs Protokoll: Nummer einheitlich (+49…), E-Mail klein. */
export const empfaengerText = (kanal: MessageChannel, an: string) =>
  kanal === "email" ? an.trim().toLowerCase() : normalizePhoneNumberForSms(an);

export const protokolliereNachricht = async (
  a: Omit<NachrichtAuftrag, "vorab">,
  status: NachrichtStatus,
  fehler?: string,
) => {
  try {
    const { error } = await supabase
      .from("kunde_nachricht")
      .insert(protokollZeile(a, status, fehler));
    if (error) throw error;
  } catch (e) {
    console.error("Nachricht konnte nicht protokolliert werden", e);
  }
};

/** Zeile für kunde_nachricht (ohne Supabase, testbar) */
export const protokollZeile = (
  a: Omit<NachrichtAuftrag, "vorab">,
  status: NachrichtStatus,
  fehler?: string,
) => {
  const kundeId =
    a.kundeId == null || a.kundeId === "" ? null : Number(a.kundeId);
  return {
    kunde_id: kundeId != null && Number.isFinite(kundeId) ? kundeId : null,
    kanal: a.kanal,
    an: empfaengerText(a.kanal, a.an),
    betreff: a.betreff?.trim() || null,
    text: a.protokollText ?? a.text,
    anlass: a.anlass ?? null,
    status,
    fehler: fehler ?? null,
  };
};

export const sendeNachricht = async (
  a: NachrichtAuftrag,
): Promise<NachrichtErgebnis> => {
  if (a.kanal === "whatsapp") {
    if (!whatsappCloudAktiv() && whatsappLinkAktiv()) {
      // Übergangslösung: WhatsApp-App am Laden-PC mit fertigem Text öffnen
      openExternalMessage(
        buildExternalMessageUrl("whatsapp", { to: a.an, message: a.text }),
        a.vorab,
      );
      void protokolliereNachricht(a, "an_app_uebergeben");
      return { ok: true, status: "an_app_uebergeben" };
    }
    if (a.vorab && !a.vorab.closed) a.vorab.close();
    if (!whatsappBusinessAktiv()) {
      return {
        ok: false,
        status: "fehler",
        fehler: WHATSAPP_NICHT_EINGERICHTET,
      };
    }
    const ergebnis = await sendMessage("whatsapp", {
      to: normalizePhoneNumberForSms(a.an).replace(/^\+/, ""),
      message: a.text,
    });
    const status: NachrichtStatus = ergebnis.success ? "gesendet" : "fehler";
    void protokolliereNachricht(a, status, ergebnis.error);
    return { ok: ergebnis.success, status, fehler: ergebnis.error };
  }

  openExternalMessage(
    buildExternalMessageUrl(a.kanal, {
      to: a.an,
      message: a.text,
      subject: a.betreff,
    }),
    a.vorab,
  );
  void protokolliereNachricht(a, "an_app_uebergeben");
  return { ok: true, status: "an_app_uebergeben" };
};

/** Hinweis für die SMS-Knöpfe: die SMS geht über das verbundene iPhone. */
export const SMS_HINWEIS =
  "Die SMS wird über das iPhone gesendet, das mit diesem Mac verbunden ist (Nachrichten-App).";
