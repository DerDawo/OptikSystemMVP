-- Startseite: Aufträge lassen sich mit einer Taste aus den Listen
-- "Abholbereite Brillen", "Nicht abgeholt" und "Überfällige Aufträge" nehmen
-- (z. B. alte Aufträge, die längst erledigt sind, aber nie als
-- fertig/abgeholt eingetragen wurden). Der Auftrag selbst bleibt unverändert;
-- gespeichert wird nur der Tag des Ausblendens.

alter table public.brille
  add column if not exists "StartseiteAusgeblendet" date;

comment on column public.brille."StartseiteAusgeblendet" is
  'Tag, an dem der Auftrag aus den Startseiten-Listen genommen wurde';
