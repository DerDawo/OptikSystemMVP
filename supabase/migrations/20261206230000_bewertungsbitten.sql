-- Bewertungsbitten nach der Brillenabholung: Link zum Google-Unternehmensprofil
-- ("Nach Rezensionen fragen") in den Betriebsdaten und das Datum der letzten
-- Bitte pro Kunde, damit niemand öfter als einmal im Jahr gefragt wird.
-- Nur neue, leere Spalten - vorhandene Daten bleiben unverändert.

alter table public.betrieb
  add column if not exists "GoogleBewertungsLink" text;

comment on column public.betrieb."GoogleBewertungsLink" is
  'Link zur Google-Bewertung (Unternehmensprofil -> "Nach Rezensionen fragen"), für Bewertungsbitten.';

alter table public.kunde
  add column if not exists "BewertungAngefragt" date;

comment on column public.kunde."BewertungAngefragt" is
  'Datum der letzten Bitte um eine Google-Bewertung (Karte "Bewertungsbitten" im Dashboard).';
