// WhatsApp-Assistent: Empfang von WhatsApp-Nachrichten (Cloud API von Meta),
// KI-Antwortvorschlag und Versand.
//
//   GET  /whatsapp-agent          Prüfung beim Einrichten des Webhooks (hub.challenge)
//   POST /whatsapp-agent          Webhook von Meta (signiert mit dem App-Geheimnis)
//   POST /whatsapp-agent/senden   Antwort aus UNICORN senden (angemeldeter Mitarbeiter)
//
// Bereitstellen ohne JWT-Prüfung (Meta schickt keins; /senden prüft selbst):
//   supabase functions deploy whatsapp-agent --no-verify-jwt
//
// Secrets: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID (wie send-whatsapp),
// WHATSAPP_APP_SECRET (App-Geheimnis der Meta-App), WHATSAPP_VERIFY_TOKEN
// (frei gewählt, beim Webhook in Meta eintragen), ANTHROPIC_API_KEY,
// optional WHATSAPP_API_VERSION, DEV_ALLOWED_RECIPIENTS.
import Anthropic from 'npm:@anthropic-ai/sdk@0.128.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { corsHeaders } from '../_shared/cors.ts';
import { checkRecipientAllowed } from '../_shared/recipientAllowlist.ts';
import {
    ANTWORT_SCHEMA,
    darfAutomatischAntworten,
    gleich,
    kiEingabe,
    leseKiAntwort,
    leseWebhook,
    signaturGueltig,
    systemPrompt,
    type Eingang,
} from './logik.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false },
});

const antwort = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const jetztText = () =>
    new Intl.DateTimeFormat('de-DE', {
        timeZone: 'Europe/Berlin',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date()) + ' Uhr';

// ---------------------------------------------------------------- Versand

const whatsappSenden = async (an: string, text: string): Promise<{ id?: string; fehler?: string }> => {
    const blockiert = checkRecipientAllowed(an);
    if (blockiert) return { fehler: blockiert };
    const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
    const nummerId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
    const version = Deno.env.get('WHATSAPP_API_VERSION') ?? 'v21.0';
    if (!token || !nummerId) return { fehler: 'WhatsApp-Versand ist nicht eingerichtet.' };
    // Freier Text geht nur innerhalb von 24 Stunden nach der letzten
    // Kundennachricht. Danach verlangt Meta eine freigegebene Vorlage.
    const r = await fetch(`https://graph.facebook.com/${version}/${nummerId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: an, type: 'text', text: { body: text } }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return { fehler: d?.error?.message ?? `WhatsApp-Fehler ${r.status}` };
    return { id: d?.messages?.[0]?.id };
};

// Ausgehende Nachricht speichern und offene Nachrichten dieser Nummer abschließen
const gesendetMerken = async (
    nummer: string,
    text: string,
    waId: string | undefined,
    von: string,
    kundeId: number | null,
    statusDerOffenen: 'beantwortet' | 'automatisch',
) => {
    const { error } = await db.from('whatsapp_nachricht').insert({
        wa_id: waId ?? null,
        richtung: 'aus',
        nummer,
        kunde_id: kundeId,
        text,
        status: 'erledigt',
        gesendet_von: von,
    });
    if (error) console.error('whatsapp_nachricht aus', error);
    await db
        .from('whatsapp_nachricht')
        .update({ status: statusDerOffenen, erledigt_am: new Date().toISOString(), erledigt_von: von })
        .eq('nummer', nummer)
        .eq('richtung', 'ein')
        .in('status', ['neu', 'vorschlag', 'fehler']);
};

// ---------------------------------------------------------------- Eingang

const kiVorschlag = async (nachricht: Eingang, kundeId: number | null) => {
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY fehlt');

    const [{ data: o }, { data: konf }, { data: wissen }, { data: verlauf }, auftrag] = await Promise.all([
        db.rpc('telefon_oeffnungsstatus'),
        db.rpc('buchung_konfiguration'),
        db.rpc('telefon_wissen_suchen', { p_frage: nachricht.text.slice(0, 300) }),
        db
            .from('whatsapp_nachricht')
            .select('richtung, text')
            .eq('nummer', nachricht.nummer)
            .order('created_at', { ascending: false })
            .limit(10),
        kundeId ? db.rpc('whatsapp_auftragsstatus', { p_kunde_id: kundeId }).then((r) => r.data) : Promise.resolve(null),
    ]);

    const firma = (konf as { firma?: string } | null)?.firma ?? 'unseren Augenoptiker';
    const client = new Anthropic({ apiKey });
    const r = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 4000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: ANTWORT_SCHEMA } },
        // Bei einer Ablehnung durch die Sicherheitsfilter übernimmt
        // automatisch ein passendes Ersatzmodell
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: systemPrompt(firma),
        messages: [
            {
                role: 'user',
                content: kiEingabe({
                    jetzt: jetztText(),
                    oeffnung: (o ?? { text: '', woche: '' }) as { text: string; woche: string },
                    wissen: (wissen ?? []) as { frage: string; antwort: string }[],
                    auftrag: auftrag as { anrede?: string; auftraege?: unknown[] } | null,
                    verlauf: ((verlauf ?? []) as { richtung: 'ein' | 'aus'; text: string | null }[]).reverse(),
                }),
            },
        ],
    });
    if (r.stop_reason === 'refusal') return { ki: null, auftraegeGefunden: false };
    const text = r.content
        .filter((b) => b.type === 'text')
        .map((b) => (b as { text: string }).text)
        .join('');
    const auftraege = (auftrag as { auftraege?: unknown[] } | null)?.auftraege ?? [];
    return { ki: leseKiAntwort(text), auftraegeGefunden: auftraege.length > 0 };
};

const verarbeiten = async (n: Eingang) => {
    const { data: kundeId } = await db.rpc('telefon_kunde_zur_nummer', { p_nummer: '+' + n.nummer });
    const { data: neu, error } = await db
        .from('whatsapp_nachricht')
        .upsert(
            {
                wa_id: n.wa_id,
                richtung: 'ein',
                nummer: n.nummer,
                profilname: n.profilname,
                kunde_id: kundeId ?? null,
                text: n.text,
                typ: n.typ,
                status: 'neu',
            },
            { onConflict: 'wa_id', ignoreDuplicates: true },
        )
        .select('id');
    if (error) throw error;
    const id = neu?.[0]?.id;
    if (!id) return; // schon bekannt (Meta wiederholt Webhooks)

    try {
        const { ki, auftraegeGefunden } = await kiVorschlag(n, (kundeId as number | null) ?? null);
        if (!ki) {
            await db.from('whatsapp_nachricht').update({ status: 'fehler', fehler: 'Kein KI-Vorschlag.' }).eq('id', id);
            return;
        }
        // Ältere Vorschläge derselben Nummer sind überholt
        await db
            .from('whatsapp_nachricht')
            .update({ vorschlag: null })
            .eq('nummer', n.nummer)
            .eq('richtung', 'ein')
            .neq('id', id)
            .in('status', ['neu', 'vorschlag', 'fehler']);
        await db
            .from('whatsapp_nachricht')
            .update({ status: 'vorschlag', kategorie: ki.kategorie, vorschlag: ki.antwort, dringend: ki.dringend })
            .eq('id', id);

        const { data: einst } = await db.from('whatsapp_einstellung').select('auto_antwort').eq('id', 1).maybeSingle();
        const automatisch = darfAutomatischAntworten(ki, {
            autoAn: !!einst?.auto_antwort,
            kundeBekannt: kundeId != null,
            auftraegeGefunden,
        });
        if (automatisch) {
            const s = await whatsappSenden(n.nummer, ki.antwort);
            if (s.fehler) {
                await db.from('whatsapp_nachricht').update({ fehler: s.fehler }).eq('id', id);
            } else {
                await gesendetMerken(n.nummer, ki.antwort, s.id, 'KI-Assistent', (kundeId as number | null) ?? null, 'automatisch');
            }
        }
    } catch (fehler) {
        console.error('whatsapp-agent KI', fehler);
        await db
            .from('whatsapp_nachricht')
            .update({ status: 'fehler', fehler: String((fehler as Error)?.message ?? fehler).slice(0, 500) })
            .eq('id', id);
    }
};

const echoMerken = async (e: { wa_id: string; nummer: string; text: string; typ: string }) => {
    const { data: kundeId } = await db.rpc('telefon_kunde_zur_nummer', { p_nummer: '+' + e.nummer });
    const { error } = await db.from('whatsapp_nachricht').upsert(
        {
            wa_id: e.wa_id,
            richtung: 'aus',
            nummer: e.nummer,
            kunde_id: kundeId ?? null,
            text: e.text,
            typ: e.typ,
            status: 'erledigt',
            gesendet_von: 'WhatsApp-App',
        },
        { onConflict: 'wa_id', ignoreDuplicates: true },
    );
    if (error) console.error('whatsapp echo', error);
    // Im Laden per App beantwortet: offene Nachrichten dieser Nummer sind erledigt
    await db
        .from('whatsapp_nachricht')
        .update({ status: 'beantwortet', erledigt_am: new Date().toISOString(), erledigt_von: 'WhatsApp-App' })
        .eq('nummer', e.nummer)
        .eq('richtung', 'ein')
        .in('status', ['neu', 'vorschlag', 'fehler']);
};

// ---------------------------------------------------------------- Senden aus UNICORN

const sendenAusUnicorn = async (req: Request, roh: string) => {
    const auth = req.headers.get('Authorization') ?? '';
    const nutzer = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
        auth: { persistSession: false },
        global: { headers: { Authorization: auth } },
    });
    const { data: u } = await nutzer.auth.getUser();
    const { data: darf } = await nutzer.rpc('darf_lesen');
    if (!u?.user || darf !== true) return antwort({ error: 'Nicht berechtigt.' }, 401);

    let e: { nummer?: string; text?: string };
    try {
        e = JSON.parse(roh);
    } catch {
        return antwort({ error: 'Ungültiger Body.' }, 400);
    }
    const nummer = String(e.nummer ?? '').replace(/[^0-9]/g, '');
    const text = String(e.text ?? '').trim().slice(0, 4000);
    if (!nummer || !text) return antwort({ error: 'Nummer und Text sind erforderlich.' }, 400);

    const s = await whatsappSenden(nummer, text);
    if (s.fehler) return antwort({ error: s.fehler }, 502);
    const { data: k } = await db
        .from('whatsapp_nachricht')
        .select('kunde_id')
        .eq('nummer', nummer)
        .not('kunde_id', 'is', null)
        .limit(1)
        .maybeSingle();
    await gesendetMerken(nummer, text, s.id, u.user.email ?? 'Mitarbeiter', (k?.kunde_id as number | null) ?? null, 'beantwortet');
    return antwort({ ok: true });
};

// ---------------------------------------------------------------- Verteiler

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    const url = new URL(req.url);
    const pfad = url.pathname.replace(/^.*\/whatsapp-agent/, '').replace(/\/+$/, '');

    // Webhook-Prüfung beim Einrichten in Meta
    if (req.method === 'GET' && pfad === '') {
        const token = Deno.env.get('WHATSAPP_VERIFY_TOKEN') ?? '';
        if (url.searchParams.get('hub.mode') === 'subscribe' && token && gleich(url.searchParams.get('hub.verify_token') ?? '', token)) {
            return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
        }
        return new Response('Nicht berechtigt.', { status: 403 });
    }
    if (req.method !== 'POST') return antwort({ error: 'Nur POST.' }, 405);

    const roh = await req.text();
    if (pfad === '/senden') {
        try {
            return await sendenAusUnicorn(req, roh);
        } catch (fehler) {
            console.error('whatsapp-agent senden', fehler);
            return antwort({ error: 'Technischer Fehler beim Senden.' }, 500);
        }
    }
    if (pfad !== '') return antwort({ error: 'Unbekannter Pfad.' }, 404);

    const geheim = Deno.env.get('WHATSAPP_APP_SECRET') ?? '';
    if (!(await signaturGueltig(req.headers.get('x-hub-signature-256'), roh, geheim))) {
        return antwort({ error: 'Signatur ungültig.' }, 401);
    }

    let body: unknown;
    try {
        body = JSON.parse(roh);
    } catch {
        return antwort({ error: 'Ungültiger Body.' }, 400);
    }
    const { eingang, echos } = leseWebhook(body);
    const arbeit = (async () => {
        for (const e of echos) await echoMerken(e);
        for (const n of eingang) {
            try {
                await verarbeiten(n);
            } catch (fehler) {
                console.error('whatsapp-agent eingang', fehler);
            }
        }
    })();
    // Meta erwartet schnell eine Antwort. KI und Versand laufen danach weiter.
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(arbeit);
    else await arbeit;
    return antwort({ ok: true });
});
