// Schickt den leeren Fragebogen zum Termin per WhatsApp (Cloud API von Meta)
// an Kunden mit neuer Online-Terminanfrage. Aufruf jede Minute per pg_cron,
// Einrichtung und Text der Meta-Vorlage: supabase/README.md.
//
// Gesendet wird an offene Anfragen mit WhatsApp-Zustimmung,
//   - die neu sind (höchstens 2 Stunden alt), wenn
//     buchung_einstellung.fragebogen_automatisch an ist, oder
//   - bei denen ein Mitarbeiter den Versand angefordert hat.
//
// Ohne JWT-Prüfung bereitstellen, damit pg_cron sie aufrufen kann. Sie nimmt
// keine Eingaben an und gibt nur Zählwerte zurück; jede Anfrage wird
// höchstens einmal verschickt.
//
// Secrets: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
// WHATSAPP_FRAGEBOGEN_VORLAGE (Name der genehmigten Vorlage), FRAGEBOGEN_URL
// (öffentliche Adresse der PDF), optional WHATSAPP_API_VERSION,
// DEV_ALLOWED_RECIPIENTS.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { checkRecipientAllowed } from '../_shared/recipientAllowlist.ts';
import { handynummer, vorlagenNachricht, type OffeneAnfrage } from './logik.ts';

const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false },
});

const antwort = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const SPALTEN = 'id, vorname, nachname, telefon, kunde_id';

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return antwort({ error: 'Methode nicht erlaubt.' }, 405);

    const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
    const nummerId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
    const vorlage = Deno.env.get('WHATSAPP_FRAGEBOGEN_VORLAGE');
    const pdfUrl = Deno.env.get('FRAGEBOGEN_URL');
    const version = Deno.env.get('WHATSAPP_API_VERSION') ?? 'v21.0';
    if (!token || !nummerId || !vorlage || !pdfUrl) {
        return antwort({ error: 'Fragebogen-Versand ist nicht eingerichtet.' }, 503);
    }

    const { data: konf, error: konfFehler } = await db
        .from('buchung_einstellung')
        .select('fragebogen_automatisch')
        .eq('id', 1)
        .maybeSingle();
    if (konfFehler) return antwort({ error: 'Datenbankfehler.' }, 500);

    const angefordert = await db
        .from('buchung_anfrage')
        .select(SPALTEN)
        .eq('fragebogen_status', 'angefordert')
        .order('created_at')
        .limit(20);
    const neu = konf?.fragebogen_automatisch
        ? await db
              .from('buchung_anfrage')
              .select(SPALTEN)
              .eq('status', 'offen')
              .eq('whatsapp_einwilligung', true)
              .is('fragebogen_status', null)
              .gte('created_at', new Date(Date.now() - 2 * 3600_000).toISOString())
              .order('created_at')
              .limit(20)
        : { data: [], error: null };
    if (angefordert.error || neu.error) return antwort({ error: 'Datenbankfehler.' }, 500);

    let gesendet = 0;
    let fehler = 0;
    const abarbeiten = async (a: OffeneAnfrage, vorher: 'angefordert' | null) => {
        // Vor dem Senden belegen, damit parallele Aufrufe nicht doppelt senden.
        // Bricht die Funktion danach ab, bleibt "fehler" stehen.
        const belegen = db
            .from('buchung_anfrage')
            .update({
                fragebogen_status: 'fehler',
                fragebogen_fehler: 'Versand wurde unterbrochen.',
                fragebogen_am: new Date().toISOString(),
            })
            .eq('id', a.id);
        const { data: belegt, error } = await (vorher
            ? belegen.eq('fragebogen_status', vorher)
            : belegen.is('fragebogen_status', null)
        ).select('id');
        if (error || !belegt?.length) return;

        const an = handynummer(a.telefon);
        let problem = an ? checkRecipientAllowed(an) : 'Keine Handynummer angegeben.';
        if (an && !problem) {
            try {
                const r = await fetch(`https://graph.facebook.com/${version}/${nummerId}/messages`, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(vorlagenNachricht(an, a, vorlage, pdfUrl)),
                });
                if (!r.ok) {
                    const d = await r.json().catch(() => ({}));
                    problem = d?.error?.message ?? `WhatsApp-Fehler ${r.status}`;
                }
            } catch {
                problem = 'WhatsApp ist nicht erreichbar.';
            }
        }

        const { error: statusFehler } = await db
            .from('buchung_anfrage')
            .update({ fragebogen_status: problem ? 'fehler' : 'gesendet', fragebogen_fehler: problem })
            .eq('id', a.id);
        if (statusFehler) console.error('fragebogen_status', statusFehler.message);
        if (an) {
            const { error: protokollFehler } = await db.from('kunde_nachricht').insert({
                kunde_id: a.kunde_id,
                kanal: 'whatsapp',
                an: `+${an}`,
                text: 'Fragebogen zum Termin (PDF)',
                anlass: 'Fragebogen zum Termin',
                status: problem ? 'fehler' : 'gesendet',
                fehler: problem,
                gesendet_von: vorher ? 'System' : 'Automatisch',
            });
            if (protokollFehler) console.error('kunde_nachricht', protokollFehler.message);
        }
        if (problem) fehler++;
        else gesendet++;
    };

    for (const a of (angefordert.data ?? []) as OffeneAnfrage[]) await abarbeiten(a, 'angefordert');
    for (const a of (neu.data ?? []) as OffeneAnfrage[]) await abarbeiten(a, null);

    return antwort({ gesendet, fehler });
});
