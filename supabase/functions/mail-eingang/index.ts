// Nimmt Mails an service@ und info@augenoptik-ulm.de entgegen und legt sie in
// UNICORN ab (beide Adressen leiten an denselben Postmark-Server weiter).
//
// Ablauf: Keymachine leitet info@ zusätzlich an die Empfangsadresse eines
// Postmark-Inbound-Servers weiter. Postmark ruft diese Funktion mit der Mail
// als JSON auf (Inbound-Webhook, Format siehe
// https://postmarkapp.com/developer/webhooks/inbound-webhook).
//
// Absicherung: Postmark sendet die Zugangsdaten aus der Webhook-Adresse als
// HTTP Basic Auth mit, also im Postmark-Inbound-Server als Webhook eintragen:
//   https://postmark:<MAIL_EINGANG_TOKEN>@<ref>.supabase.co/functions/v1/mail-eingang
// Der Benutzername ist beliebig, geprüft wird nur das Passwort.
//
// Postmark hat keine Supabase-Anmeldung, deshalb ohne JWT-Prüfung bereitstellen:
//   supabase functions deploy mail-eingang --project-ref <ref> --no-verify-jwt
//
// Secrets: MAIL_EINGANG_TOKEN (Pflicht, mind. 32 Zeichen, zufällig).
//
// Einordnung (Website-Formular, Terminanfrage, Newsletter, ...) siehe
// einordnen.ts.
//
// Antwortet bei Erfolg und bei schon übernommenen Mails mit 200. Bei Fehlern
// mit 5xx, dann stellt Postmark die Mail später erneut zu.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { htmlZuText, kategorie, websiteFormular } from './einordnen.ts';

const BUCKET = 'mail-anhaenge';
const MAX_ANHANG_BYTES = 25 * 1024 * 1024;
const MAX_TEXT = 500_000;

const antwort = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

/** Vergleich ohne Zeitunterschiede je nach Anzahl passender Zeichen. */
const gleich = (a: string, b: string) => {
    const x = new TextEncoder().encode(a);
    const y = new TextEncoder().encode(b);
    let unterschied = x.length ^ y.length;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        unterschied |= (x[i] ?? 0) ^ (y[i] ?? 0);
    }
    return unterschied === 0;
};

/** Passwort aus "Authorization: Basic base64(benutzer:passwort)". */
export const basicPasswort = (kopf: string | null): string => {
    const m = /^Basic\s+(.+)$/i.exec((kopf ?? '').trim());
    if (!m) return '';
    try {
        const klar = new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)));
        const i = klar.indexOf(':');
        return i < 0 ? '' : klar.slice(i + 1);
    } catch {
        return '';
    }
};

const text = (wert: unknown, max = 500): string | null => {
    if (typeof wert !== 'string') return null;
    const t = wert.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, max);
    return t === '' ? null : t;
};

const zeitpunkt = (wert: unknown): string | null => {
    const t = text(wert, 80);
    if (!t) return null;
    const ms = Date.parse(t);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

const sichererName = (name: string) =>
    name
        .split(/[\\/]/)
        .pop()!
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ß/g, 'ss')
        .replace(/[^A-Za-z0-9._-]+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '')
        .slice(0, 100) || 'anhang';

type Adresse = { Email?: string; Name?: string };
type PostmarkMail = {
    From?: string;
    FromName?: string;
    FromFull?: Adresse;
    To?: string;
    Cc?: string;
    ReplyTo?: string;
    Subject?: string;
    MessageID?: string;
    Date?: string;
    TextBody?: string;
    HtmlBody?: string;
    Headers?: { Name?: string; Value?: string }[];
    Attachments?: { Name?: string; Content?: string; ContentType?: string; ContentLength?: number }[];
};

/** Message-ID aus den Kopfzeilen, sonst die von Postmark vergebene. */
export const nachrichtId = (mail: PostmarkMail): string | null => {
    const kopf = (mail.Headers ?? []).find((h) => (h.Name ?? '').toLowerCase() === 'message-id');
    return text(kopf?.Value, 300) ?? text(mail.MessageID, 300);
};

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return antwort({ error: 'Methode nicht erlaubt.' }, 405);

    const erwartet = (Deno.env.get('MAIL_EINGANG_TOKEN') ?? '').trim();
    if (erwartet.length < 32) {
        return antwort({ error: 'Mail-Eingang ist noch nicht eingerichtet (MAIL_EINGANG_TOKEN fehlt oder ist zu kurz).' }, 503);
    }
    if (!gleich(basicPasswort(req.headers.get('authorization')).trim(), erwartet)) {
        return antwort({ error: 'Nicht berechtigt.' }, 401);
    }

    let mail: PostmarkMail;
    try {
        mail = (await req.json()) as PostmarkMail;
    } catch {
        return antwort({ error: 'Kein gültiges JSON.' }, 400);
    }

    const id = nachrichtId(mail);
    const von = text(mail.FromFull?.Email, 320) ?? text(mail.From, 320);
    if (!id || !von) return antwort({ error: 'Absender oder Message-ID fehlt.' }, 400);

    const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        { auth: { persistSession: false } },
    );

    const hochgeladen: string[] = [];
    try {
        const { data: vorhanden } = await supabase
            .from('mail_eingang')
            .select('id')
            .eq('Nachricht_ID', id)
            .maybeSingle();
        if (vorhanden) return antwort({ id: vorhanden.id, doppelt: true });

        // Anhänge ablegen
        const monat = new Date().toISOString().slice(0, 7);
        const anhaenge: { name: string; typ: string; groesse: number; pfad: string }[] = [];
        for (const a of mail.Attachments ?? []) {
            if (!a.Content) continue;
            const bytes = Uint8Array.from(atob(a.Content), (c) => c.charCodeAt(0));
            if (bytes.length > MAX_ANHANG_BYTES) continue;
            const name = text(a.Name, 200) ?? 'anhang';
            const typ = text(a.ContentType, 120) ?? 'application/octet-stream';
            const pfad = `${monat}/${crypto.randomUUID()}-${sichererName(name)}`;
            const hoch = await supabase.storage.from(BUCKET).upload(pfad, bytes, { contentType: typ, upsert: false });
            if (hoch.error) throw new Error(`Anhang ${name}: ${hoch.error.message}`);
            hochgeladen.push(pfad);
            anhaenge.push({ name, typ, groesse: bytes.length, pfad });
        }

        // Website-Formular: Absender ist der Kunde aus dem Formular
        const betreff = text(mail.Subject, 1000);
        const klartext = typeof mail.TextBody === 'string' && mail.TextBody.trim()
            ? mail.TextBody
            : htmlZuText(typeof mail.HtmlBody === 'string' ? mail.HtmlBody : '');
        const formular = websiteFormular(von, betreff, klartext);
        const art = kategorie({
            von,
            vonName: text(mail.FromFull?.Name, 200) ?? text(mail.FromName, 200),
            betreff,
            text: klartext,
            kopfzeilen: mail.Headers ?? [],
        });

        const { data: zeile, error } = await supabase
            .from('mail_eingang')
            .insert({
                Nachricht_ID: id,
                Empfangen: zeitpunkt(mail.Date) ?? new Date().toISOString(),
                Kategorie: art,
                Quelle: formular ? 'Website' : 'Mail',
                Telefon: formular?.telefon ?? null,
                Von: (formular?.email ?? von).toLowerCase(),
                Von_Name: formular
                    ? formular.name
                    : text(mail.FromFull?.Name, 200) ?? text(mail.FromName, 200),
                An: text(mail.To, 2000),
                Cc: text(mail.Cc, 2000),
                Antwort_An: formular ? null : text(mail.ReplyTo, 320),
                Betreff: betreff,
                Text: typeof mail.TextBody === 'string' ? mail.TextBody.slice(0, MAX_TEXT) : null,
                Html: typeof mail.HtmlBody === 'string' ? mail.HtmlBody.slice(0, MAX_TEXT) : null,
                Anhaenge: anhaenge,
            })
            .select('id, kunde_id, "Kategorie"')
            .single();
        if (error || !zeile) {
            if (hochgeladen.length) await supabase.storage.from(BUCKET).remove(hochgeladen);
            // Gleichzeitig doppelt zugestellt: gilt als übernommen
            if (error?.code === '23505') return antwort({ doppelt: true });
            console.error('mail-eingang insert', error);
            return antwort({ error: 'Mail konnte nicht eingetragen werden.' }, 502);
        }
        return antwort({ id: zeile.id, kundeId: zeile.kunde_id, kategorie: zeile.Kategorie, doppelt: false });
    } catch (fehler) {
        console.error('mail-eingang', fehler);
        if (hochgeladen.length) await supabase.storage.from(BUCKET).remove(hochgeladen);
        return antwort({ error: 'Interner Fehler beim Mail-Eingang.' }, 500);
    }
});
