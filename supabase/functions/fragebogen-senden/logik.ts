// Reine Hilfsfunktionen von fragebogen-senden (ohne Deno, testbar aus my-admin)

export type OffeneAnfrage = {
    id: number;
    vorname: string;
    nachname: string;
    telefon: string | null;
    kunde_id: number | null;
};

/** Deutsche Handynummer als 4917…, sonst null (Festnetz hat meist kein WhatsApp). */
export const handynummer = (telefon: string | null): string | null => {
    let n = (telefon ?? '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
    if (n.startsWith('00')) n = `+${n.slice(2)}`;
    if (n.startsWith('0')) n = `+49${n.slice(1)}`;
    return /^\+491[5-7]\d{7,10}$/.test(n) ? n.slice(1) : null;
};

/** Vorlagen-Nachricht mit PDF im Kopf und dem Namen als einzigem Platzhalter. */
export const vorlagenNachricht = (an: string, a: OffeneAnfrage, vorlage: string, pdfUrl: string) => ({
    messaging_product: 'whatsapp',
    to: an,
    type: 'template',
    template: {
        name: vorlage,
        language: { code: 'de' },
        components: [
            {
                type: 'header',
                parameters: [{ type: 'document', document: { link: pdfUrl, filename: 'Fragebogen.pdf' } }],
            },
            { type: 'body', parameters: [{ type: 'text', text: `${a.vorname} ${a.nachname}`.trim() }] },
        ],
    },
});
