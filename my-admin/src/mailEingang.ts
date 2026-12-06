// Reine Hilfsfunktionen für den Posteingang info@ (MailEingangSeite.tsx).

export type MailAnhang = {
  name: string;
  typ: string;
  groesse: number;
  pfad: string;
};

export type MailEingang = {
  id: number;
  Empfangen: string;
  Von: string;
  Von_Name: string | null;
  An: string | null;
  Cc: string | null;
  Antwort_An: string | null;
  Betreff: string | null;
  Text: string | null;
  Html: string | null;
  Anhaenge: MailAnhang[] | null;
  Kategorie: MailKategorie;
  Quelle: "Mail" | "Website";
  Telefon: string | null;
  Gelesen: boolean;
  Erledigt: boolean;
  kunde_id: number | null;
};

export const MAIL_BUCKET = "mail-anhaenge";

export type MailKategorie =
  | "Terminanfrage"
  | "Kontaktanfrage"
  | "Anamnesebogen"
  | "Anfrage"
  | "Newsletter"
  | "Sonstiges";

/** Wie supabase/functions/mail-eingang/einordnen.ts */
export const WICHTIGE_KATEGORIEN: MailKategorie[] = [
  "Terminanfrage",
  "Kontaktanfrage",
  "Anamnesebogen",
  "Anfrage",
];

export const istWichtig = (k: MailKategorie) => WICHTIGE_KATEGORIEN.includes(k);

/** Farbe des Kategorie-Chips (MUI-Farbname). */
export const kategorieFarbe = (
  k: MailKategorie,
): "error" | "primary" | "secondary" | "success" | "default" =>
  k === "Terminanfrage"
    ? "error"
    : k === "Kontaktanfrage"
      ? "primary"
      : k === "Anamnesebogen"
        ? "secondary"
        : k === "Anfrage"
          ? "success"
          : "default";

/** "Max Muster <max@example.de>" oder nur die Adresse. */
export const absenderAnzeige = (m: Pick<MailEingang, "Von" | "Von_Name">) =>
  m.Von_Name && m.Von_Name.trim() && m.Von_Name.trim() !== m.Von
    ? `${m.Von_Name.trim()} <${m.Von}>`
    : m.Von;

const ENTITAETEN: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
};

/**
 * Kurzer Vorschautext für die Liste, ohne Zeilenumbrüche. Bei Formularen
 * der Website (Quelle "Website") die Nachricht bzw. der Text nach den
 * Kontaktdaten, die ohnehin als Absender und Telefon dastehen.
 */
export const vorschau = (
  m: Pick<MailEingang, "Text" | "Html"> & { Quelle?: MailEingang["Quelle"] },
  laenge = 120,
): string => {
  const roh =
    m.Text && m.Text.trim()
      ? m.Text
      : (m.Html ?? "")
          .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
          .replace(/<[^>]+>/g, " ");
  let t = roh
    .replace(/&(#\d+|[a-z]+);/gi, (ganz, name: string) =>
      name.startsWith("#")
        ? String.fromCharCode(Number(name.slice(1)))
        : (ENTITAETEN[name] ?? ganz),
    )
    .replace(/[|*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (m.Quelle === "Website") {
    const nachricht = /\bNachricht\b\s*(.+)$/i.exec(t);
    if (nachricht) t = nachricht[1];
    else t = t.replace(/^.*?\bTelefon\b\s*[\d\s/+()-]*/i, "").trim() || t;
  }
  return t.length > laenge ? `${t.slice(0, laenge - 1)}…` : t;
};

/** Dateigröße lesbar: 980 B, 12 KB, 3,4 MB. */
export const groesseText = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
};

/**
 * HTML einer Mail zum Anzeigen in einem abgeschotteten iframe (sandbox ohne
 * Skripte): Die Content-Security-Policy blockt alle Inhalte aus dem Internet,
 * damit z. B. Zählpixel von Newslettern nicht nachladen. Links öffnen in
 * einem neuen Fenster.
 */
export const sicheresMailHtml = (html: string) =>
  `<!doctype html><html><head><meta charset="utf-8">` +
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">` +
  `<base target="_blank">` +
  `<style>body{font-family:-apple-system,system-ui,sans-serif;font-size:14px;margin:12px;word-wrap:break-word}img{max-width:100%;height:auto}</style>` +
  `</head><body>${html}</body></html>`;
