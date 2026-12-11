-- Neues Formular "Antrag Arbeitsschutzbrille": Antrag an den Arbeitgeber auf
-- Kostenübernahme für eine Arbeitsschutzbrille mit Sehstärke (DIN EN 166) im
-- Rechnungsdesign. Mitarbeiter, Arbeitgeber, Gläserwerte und Kosten kommen aus
-- Kundenkartei/Auftrag, Tätigkeit und Gefährdung werden in der Vorschau
-- eingetippt. Layout: my-admin/src/antragArbeitsschutzbrilleTemplate.ts.
-- Nur eine neue Kategorie und ein neuer Vorlagen-Datensatz, keine Kundendaten.

alter table public.dokumentvorlage
  drop constraint if exists dokumentvorlage_kategorie_check;
alter table public.dokumentvorlage
  add constraint dokumentvorlage_kategorie_check check ("Kategorie" in (
    'Sehtest',
    'Werkstattkarte',
    'Berechtigungsschein',
    'Privatrezept',
    'Rezeptdruck Arzt',
    'Reparaturschein',
    'Rechnung',
    'Mahnung',
    'Antrag Zuschuss',
    'Antrag Sozialamt',
    'Berechtigungsschein AOK',
    'Optometrische Verordnung',
    'Optometrische Verordnung GKV',
    'Beobachtungsbogen',
    'Antrag BAP',
    'Kostenvoranschlag',
    'Erprobungsprotokoll',
    'Rezeptanfrage Augenarzt',
    'Anamnesebogen',
    'Berechtigungsschein GKV',
    'Erprobungsbericht Lupe',
    'Abholbestätigung',
    'Antrag Jugendamt',
    'Auftragszettel',
    'Gutachten Kinderoptometrie',
    'Glasbestellung POL',
    'Patientenanfrage',
    'Rechnung Bildschirmarbeitsplatzbrille',
    'Rechnung Arbeitsschutzbrille',
    'Antrag SRH',
    'Optometrische Verordnung Vordruck',
    'Trockenes Auge',
    'Antrag Jobcenter',
    'Auswertungsbogen',
    'Sehvermögen Klasse C/D',
    'Merkblatt Sehtest Lkw/Bus',
    'Rechnung Sehtest C/D',
    'Führerschein-Bescheinigung',
    'Reparaturauftrag HSC',
    'Antrag Arbeitsschutzbrille'
  ));

insert into public.dokumentvorlage ("Name", "Kategorie", "Vorlagentext", "Aktiv")
select
  'Antrag Arbeitsschutzbrille (Arbeitgeber)',
  'Antrag Arbeitsschutzbrille',
  'Hinweis: Der Text dieser Vorlage wird nicht verwendet. Das Layout kommt aus my-admin/src/antragArbeitsschutzbrilleTemplate.ts.',
  true
where not exists (
  select 1 from public.dokumentvorlage
  where "Kategorie" = 'Antrag Arbeitsschutzbrille'
);
