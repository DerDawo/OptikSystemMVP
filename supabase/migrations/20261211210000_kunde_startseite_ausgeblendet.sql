-- Startseite, Liste "Zuletzt angelegt oder angesehen": Kunden lassen sich mit
-- einer Taste aus der Liste nehmen. Gespeichert wird nur der Zeitpunkt; wird
-- der Kunde danach wieder angesehen, erscheint er wieder. Am Kunden selbst
-- ändert sich nichts.

alter table public.kunde
  add column if not exists "StartseiteAusgeblendet" timestamptz;

comment on column public.kunde."StartseiteAusgeblendet" is
  'Zeitpunkt, an dem der Kunde aus "Zuletzt angelegt oder angesehen" genommen wurde';
