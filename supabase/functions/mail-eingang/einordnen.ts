// Ordnet eingehende Mails an info@ ein (reine Funktionen, getestet in
// my-admin/src/mailEinordnen.test.ts).
//
// Kategorien:
//   Terminanfrage   Kontaktformular der Website, Nachricht nennt einen Termin
//   Kontaktanfrage  Kontaktformular der Website, sonstige Frage
//   Anamnesebogen   Anamnesebogen der Website
//   Anfrage         persönliche Mail eines Kunden (bekannte Adresse) oder
//                   von einer privaten Adresse (web.de, gmail.com, ...)
//   Newsletter      Werbung, Newsletter, Verteiler
//   Sonstiges       Firmen, Verbände, Lieferanten und automatische Mails
//                   (Rechnungen, Benachrichtigungen, ...)
//   Spam            von Postmark als Spam bewertet, oder gibt sich als Bank/
//                   Paketdienst aus und kommt von einer fremden Adresse
// "Wichtig" sind die ersten vier (siehe WICHTIGE_KATEGORIEN).

export type Kategorie =
    | 'Terminanfrage'
    | 'Kontaktanfrage'
    | 'Anamnesebogen'
    | 'Anfrage'
    | 'Newsletter'
    | 'Sonstiges'
    | 'Spam';

export const WICHTIGE_KATEGORIEN: Kategorie[] = ['Terminanfrage', 'Kontaktanfrage', 'Anamnesebogen', 'Anfrage'];

/** Absender der Website-Formulare (WordPress). */
export const WEBSITE_ABSENDER = /^(noreply|no-reply|wordpress)@augenoptik-ulm\.de$/i;

export type Kopfzeile = { Name?: string; Value?: string };

export type FormularDaten = {
    art: 'Kontaktanfrage' | 'Anamnesebogen';
    name: string | null;
    email: string | null;
    telefon: string | null;
    nachricht: string | null;
};

const sauber = (t: string | null | undefined) => {
    const s = (t ?? '').replace(/\s+/g, ' ').trim();
    return s === '' ? null : s;
};

/**
 * Liest die Felder aus dem Text einer Formular-Mail. Gravity Forms schreibt
 * jedes Feld als Überschrift, darunter den Wert, im Text z. B.
 *   | *Name* |
 *   | | Max Muster |
 * oder (ohne Tabelle) "Name\nMax Muster\n".
 */
export const formularFelder = (text: string): Map<string, string> => {
    const felder = new Map<string, string>();
    const zeilen = text
        .split(/\r?\n/)
        .map((z) => z.replace(/^\s*\|?\s*\|?\s*/, '').replace(/\s*\|\s*$/, '').trim())
        .filter((z) => z !== '');
    let feld: string | null = null;
    for (const z of zeilen) {
        const ueberschrift = /^\*([^*]{1,60})\*$/.exec(z);
        if (ueberschrift) {
            feld = ueberschrift[1].trim().toLowerCase();
            continue;
        }
        if (feld) {
            felder.set(feld, felder.has(feld) ? `${felder.get(feld)}\n${z}` : z);
        }
    }
    return felder;
};

/**
 * HTML einer Mail als Text, Fettgedrucktes als *Überschrift* (so schreibt
 * Gravity Forms die Feldnamen), Zeilen/Zellen als Zeilenumbruch.
 */
export const htmlZuText = (html: string): string =>
    html
        .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<(strong|b)\b[^>]*>\s*([\s\S]*?)\s*<\/\1>/gi, (_, __, inhalt: string) =>
            `\n*${inhalt.replace(/<[^>]+>/g, '').trim()}*\n`)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|td|th|li|h[1-6]|table)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&quot;/gi, '"')
        .replace(/&#0?39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&uuml;/g, 'ü').replace(/&ouml;/g, 'ö').replace(/&auml;/g, 'ä')
        .replace(/&Uuml;/g, 'Ü').replace(/&Ouml;/g, 'Ö').replace(/&Auml;/g, 'Ä').replace(/&szlig;/g, 'ß')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
        .replace(/&amp;/gi, '&')
        .split('\n')
        .map((z) => z.replace(/[ \t]+/g, ' ').trim())
        .filter((z) => z !== '')
        .join('\n');

/** Daten einer Website-Formular-Mail, sonst null. */
export const websiteFormular = (von: string, betreff: string | null, text: string | null): FormularDaten | null => {
    if (!WEBSITE_ABSENDER.test(von.trim())) return null;
    const b = (betreff ?? '').trim();
    const art = /^anamnesebogen\b/i.test(b)
        ? 'Anamnesebogen'
        : /kontaktanfrage|anfrage|termin/i.test(b)
          ? 'Kontaktanfrage'
          : null;
    if (!art) return null;
    const f = formularFelder(text ?? '');
    const email = sauber(f.get('e-mail') ?? f.get('email'));
    return {
        art,
        name: sauber(f.get('name')) ?? (art === 'Anamnesebogen' ? sauber(b.replace(/^anamnesebogen\s*/i, '')) : null),
        email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email.toLowerCase() : null,
        telefon: sauber(f.get('telefon') ?? f.get('handy') ?? f.get('telefonnummer')),
        nachricht: sauber(f.get('nachricht') ?? f.get('ihre nachricht')),
    };
};

const TERMIN_WOERTER = /\b(termin|sehtest|augenpr[üu]fung|vorbeikommen|uhrzeit|vereinbaren)\w*/i;

const kopf = (kopfzeilen: Kopfzeile[], name: string) =>
    kopfzeilen.find((h) => (h.Name ?? '').toLowerCase() === name.toLowerCase())?.Value?.trim() ?? '';

/** Massenmail (Newsletter, Verteiler, Werbung)? */
export const istMassenmail = (kopfzeilen: Kopfzeile[]) =>
    kopf(kopfzeilen, 'List-Unsubscribe') !== '' ||
    kopf(kopfzeilen, 'List-Id') !== '' ||
    /^(bulk|list|junk)$/i.test(kopf(kopfzeilen, 'Precedence'));

/** Automatisch erzeugt (Rechnungssystem, Benachrichtigung, Abwesenheitsnotiz)? */
export const istAutomatisch = (von: string, kopfzeilen: Kopfzeile[]) => {
    const auto = kopf(kopfzeilen, 'Auto-Submitted');
    return (
        (auto !== '' && auto.toLowerCase() !== 'no') ||
        /^(no-?reply|noreply|do-?not-?reply|mailer-daemon|postmaster|rechnung|invoice|billing|buchhaltung|notification|notifications|benachrichtigung|newsletter)[@.+-]/i.test(
            von.trim(),
        )
    );
};

/** Postmark bewertet eingehende Mails mit SpamAssassin; ab 5 Punkten Spam. */
export const SPAM_SCHWELLE = 5;

/** Spam-Bewertung von Postmark (X-Spam-Status / X-Spam-Score), null ohne Angabe. */
export const spamBewertung = (kopfzeilen: Kopfzeile[]): { spam: boolean; punkte: number | null } | null => {
    const status = kopf(kopfzeilen, 'X-Spam-Status');
    const roh = kopf(kopfzeilen, 'X-Spam-Score');
    const zahl = roh === '' ? null : Number(roh.replace(',', '.'));
    const punkte = zahl !== null && Number.isFinite(zahl) ? zahl : null;
    if (status === '' && punkte === null) return null;
    return { spam: /^yes\b/i.test(status) || (punkte !== null && punkte >= SPAM_SCHWELLE), punkte };
};

// Marken, die Betrüger oft vortäuschen, mit ihren echten Absender-Domains.
// Nennt der Absendername oder der Betreff die Marke, kommt die Mail aber
// nicht von einer dieser Domains, ist es eine Fälschung.
const MARKEN: { wort: RegExp; domains: string[] }[] = [
    { wort: /\b(volksbank|raiffeisenbank|vr[- ]?bank|vr banking)\b/i, domains: ['vr.de', 'volksbank.de', 'vrbank.de', 'atruvia.de', 'fiducia.de'] },
    { wort: /\bsparkasse\b/i, domains: ['sparkasse.de', 'sparkasse-gera-greiz.de', 's-finanzgruppe.de'] },
    { wort: /\b(postbank|deutsche bank)\b/i, domains: ['postbank.de', 'db.com', 'deutsche-bank.de'] },
    { wort: /\bcommerzbank\b/i, domains: ['commerzbank.de', 'commerzbank.com'] },
    { wort: /\bpaypal\b/i, domains: ['paypal.de', 'paypal.com'] },
    { wort: /\b(dhl|deutsche post)\b/i, domains: ['dhl.de', 'dhl.com', 'deutschepost.de'] },
    { wort: /\bdpd\b/i, domains: ['dpd.de', 'dpd.com'] },
    { wort: /\bhermes\b/i, domains: ['myhermes.de', 'hermesworld.com', 'hermes-europe.eu'] },
    { wort: /\bamazon\b/i, domains: ['amazon.de', 'amazon.com', 'amazonses.com'] },
    { wort: /\b(elster|finanzamt|bundeszentralamt f[üu]r steuern)\b/i, domains: ['elster.de', 'bzst.de', 'bund.de'] },
];

// Betrüger tarnen Namen mit unsichtbaren Zeichen ("EL\u00adST\u00adER")
const unsichtbar = /[\u00ad\u200b-\u200f\u2060\ufeff]/g;

const domainVon = (adresse: string) => (adresse.split('@')[1] ?? '').trim().toLowerCase().replace(/>$/, '');
const gehoertZu = (domain: string, erlaubt: string) => domain === erlaubt || domain.endsWith(`.${erlaubt}`);

/** Gibt sich die Mail als Bank/Paketdienst aus, kommt aber nicht von dort? */
export const istMarkenFaelschung = (von: string, vonName: string | null, betreff: string | null) => {
    const domain = domainVon(von);
    if (!domain) return false;
    const text = `${vonName ?? ''} ${betreff ?? ''}`.replace(unsichtbar, '');
    return MARKEN.some((m) => m.wort.test(text) && !m.domains.some((d) => gehoertZu(domain, d)));
};

/** Spam? (Postmark-Bewertung oder gefälschter Bank-/Paketabsender) */
export const istSpam = (eingabe: { von: string; vonName?: string | null; betreff: string | null; kopfzeilen: Kopfzeile[] }) =>
    spamBewertung(eingabe.kopfzeilen)?.spam === true ||
    istMarkenFaelschung(eingabe.von, eingabe.vonName ?? null, eingabe.betreff);

// Private Mail-Anbieter: von hier schreiben Kunden und Interessenten. Firmen,
// Verbände und Lieferanten schreiben von ihrer eigenen Domain; die gehören
// nicht in die Kundenpost (bekannte Kunden hebt der Datenbank-Trigger
// mail_eingang_kunde_finden trotzdem auf "Anfrage").
const PRIVATE_ANBIETER = new Set([
    'web.de', 'gmail.com', 'gmail.de', 'googlemail.com', 't-online.de', 'freenet.de', 'online.de',
    'icloud.com', 'me.com', 'mac.com', 'kabelmail.de', 'kabelmail.com', 'arcor.de', 'posteo.de',
    'posteo.net', 'mailbox.org', 'mail.de', 'email.de', 'vodafone.de', 'vodafonemail.de', '1und1.de',
    'ewe.net', 'magenta.de', 'nexgo.de', 'msn.com', 'proton.me', 'protonmail.com', 'tutanota.com',
    'tuta.io', 'unitybox.de', 'htp-tel.de', 'osnanet.de',
]);
const PRIVATE_FAMILIEN = /^(gmx|yahoo|ymail|outlook|hotmail|live|aol)\.[a-z]{2,3}(\.[a-z]{2})?$/;

/** Kommt die Mail von einem privaten Mail-Anbieter? */
export const istPrivatadresse = (von: string) => {
    const domain = domainVon(von);
    return PRIVATE_ANBIETER.has(domain) || PRIVATE_FAMILIEN.test(domain);
};

/** Kategorie einer Mail. */
export const kategorie = (eingabe: {
    von: string;
    betreff: string | null;
    text: string | null;
    kopfzeilen: Kopfzeile[];
    istKunde?: boolean;
    vonName?: string | null;
}): Kategorie => {
    const formular = websiteFormular(eingabe.von, eingabe.betreff, eingabe.text);
    if (formular) {
        if (formular.art === 'Anamnesebogen') return 'Anamnesebogen';
        return TERMIN_WOERTER.test(`${formular.nachricht ?? ''} ${eingabe.betreff ?? ''}`)
            ? 'Terminanfrage'
            : 'Kontaktanfrage';
    }
    // Ein bekannter Kunde ist immer wichtig, auch mit Verteiler-Kopfzeilen
    if (eingabe.istKunde) return 'Anfrage';
    if (istSpam(eingabe)) return 'Spam';
    if (istMassenmail(eingabe.kopfzeilen)) return 'Newsletter';
    if (istAutomatisch(eingabe.von, eingabe.kopfzeilen)) return 'Sonstiges';
    // Firmen und Verbände sind keine Kundenpost
    return istPrivatadresse(eingabe.von) ? 'Anfrage' : 'Sonstiges';
};
