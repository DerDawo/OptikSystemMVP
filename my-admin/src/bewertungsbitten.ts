import dayjs from "dayjs";

/*
 * Bewertungsbitten nach der Abholung: Wer vor 3 bis 30 Tagen eine Brille
 * abgeholt hat, eine Werbeeinwilligung gegeben hat und in den letzten
 * 12 Monaten nicht gefragt wurde, erscheint im Dashboard. Gefragt wird
 * jeder passende Kunde, nicht nur zufriedene: Google verbietet das
 * Aussortieren. Keine Gegenleistung (Rabatt, Verlosung) anbieten.
 */

export const TAGE_NACH_ABHOLUNG = 3;
export const TAGE_FENSTER = 30;
export const SPERRFRIST_TAGE = 365;

export type BewertungKunde = {
  id: number | string;
  Anrede?: string | null;
  Vorname?: string | null;
  Nachname?: string | null;
  Handy?: string | null;
  Email?: string | null;
  Werbeeinwilligung?: boolean | null;
  BewertungAngefragt?: string | null;
};

export type BewertungAbholung = {
  kunde_id?: number | string | null;
  Abholung?: string | null;
};

export type Bewertungsbitte = {
  kunde: BewertungKunde;
  abholung: string;
};

// Zeitraum für die Abfrage der Brillen (ISO-Datum, inklusive)
export const abholZeitraum = (heute: Date = new Date()) => ({
  von: dayjs(heute).subtract(TAGE_FENSTER, "day").startOf("day").toISOString(),
  bis: dayjs(heute)
    .subtract(TAGE_NACH_ABHOLUNG, "day")
    .endOf("day")
    .toISOString(),
});

export const darfGefragtWerden = (
  kunde: BewertungKunde,
  heute: Date = new Date(),
): boolean => {
  if (!kunde.Werbeeinwilligung) return false;
  if (!kunde.Handy?.trim() && !kunde.Email?.trim()) return false;
  if (!kunde.BewertungAngefragt) return true;
  return (
    dayjs(heute).diff(dayjs(kunde.BewertungAngefragt), "day") >= SPERRFRIST_TAGE
  );
};

// Eine Zeile pro Kunde (letzte Abholung), neueste Abholung zuerst
export const bewertungsbitten = (
  abholungen: BewertungAbholung[],
  kunden: BewertungKunde[],
  heute: Date = new Date(),
): Bewertungsbitte[] => {
  const nachId = new Map(kunden.map((k) => [String(k.id), k]));
  const letzte = new Map<string, string>();
  for (const a of abholungen) {
    if (a.kunde_id == null || !a.Abholung) continue;
    const id = String(a.kunde_id);
    const bisher = letzte.get(id);
    if (!bisher || dayjs(a.Abholung).isAfter(bisher))
      letzte.set(id, a.Abholung);
  }
  return [...letzte.entries()]
    .map(([id, abholung]) => ({ kunde: nachId.get(id), abholung }))
    .filter(
      (b): b is Bewertungsbitte =>
        !!b.kunde && darfGefragtWerden(b.kunde, heute),
    )
    .sort((a, b) => dayjs(b.abholung).valueOf() - dayjs(a.abholung).valueOf());
};

const anrede = (kunde: BewertungKunde) => {
  const art = (kunde.Anrede ?? "").trim();
  const name = (kunde.Nachname ?? "").trim();
  if (name && /^(Herr|Frau)$/i.test(art)) return `Guten Tag ${art} ${name}`;
  return "Guten Tag";
};

export const BEWERTUNG_BETREFF =
  "Wie zufrieden sind Sie mit Ihrer neuen Brille?";

export const bewertungsText = (
  kunde: BewertungKunde,
  link: string,
  optiker: string,
): string =>
  `${anrede(kunde)}, wir hoffen, Sie sehen mit Ihrer neuen Brille gut! ` +
  `Wenn Sie zufrieden waren, würden wir uns sehr über eine kurze Bewertung bei Google freuen: ${link.trim()} ` +
  `Und falls etwas nicht passt, melden Sie sich gern direkt bei uns. ` +
  `Vielen Dank, Ihr Team von ${optiker}.`;
