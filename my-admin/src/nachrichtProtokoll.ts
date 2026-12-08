/*
 * Anzeige des Kundenprotokolls der Nachrichten (Tabelle kunde_nachricht) in
 * der Kundenkarte: Beschriftungen für Kanal und Status. Ohne Supabase, damit
 * es sich testen lässt.
 */

export type ProtokollNachricht = {
  id: number;
  created_at: string;
  kanal: "sms" | "email" | "whatsapp";
  an: string;
  betreff: string | null;
  text: string;
  anlass: string | null;
  status: string;
  fehler: string | null;
  gesendet_von: string;
};

export const KANAL_TEXT: Record<ProtokollNachricht["kanal"], string> = {
  sms: "SMS",
  email: "E-Mail",
  whatsapp: "WhatsApp",
};

export const STATUS_TEXT: Record<string, string> = {
  an_app_uebergeben: "an App übergeben",
  gesendet: "gesendet",
  zugestellt: "zugestellt",
  gelesen: "gelesen",
  fehler: "Fehler",
};

export const statusText = (n: Pick<ProtokollNachricht, "status" | "kanal">) =>
  n.status === "an_app_uebergeben"
    ? n.kanal === "email"
      ? "an E-Mail übergeben"
      : "an SMS-App übergeben"
    : (STATUS_TEXT[n.status] ?? n.status);

/** Mitarbeiter kurz: Teil vor dem @ der E-Mail-Adresse */
export const vonText = (gesendetVon: string) =>
  gesendetVon.includes("@") ? gesendetVon.split("@")[0] : gesendetVon;
