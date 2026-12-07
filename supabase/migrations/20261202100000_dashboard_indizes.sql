-- Dashboard schneller: Indizes für die Spalten, nach denen die Startseite
-- filtert und sortiert. Ohne sie liest jede Abfrage die ganze Tabelle brille
-- (rund 43.000 Aufträge, 41 MB) - das Dashboard stellt davon etwa acht
-- Abfragen gleichzeitig (letzte 6 Monate, überfällig, nicht abgeholt,
-- Gleitsicht-Nachfrage ...).
-- Nur neue Indizes, keine Änderung an Daten oder Spalten.

create index if not exists brille_datum_idx on public.brille ("Datum");
create index if not exists brille_fertig_idx on public.brille ("Fertig");
create index if not exists brille_abholung_idx on public.brille ("Abholung");
create index if not exists kontaktlinse_datum_idx on public.kontaktlinse ("Datum");
create index if not exists kunde_last_viewed_at_idx
  on public.kunde (last_viewed_at desc) where last_viewed_at is not null;
create index if not exists kunde_aufnahmedatum_idx on public.kunde ("Aufnahmedatum");

analyze public.brille;
analyze public.kontaktlinse;
analyze public.kunde;
