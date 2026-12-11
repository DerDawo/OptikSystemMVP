-- Ausfüllbares PDF-Formular "Unfallanzeige Schüler" (DGUV U 1004) in der
-- Formulare-Liste (Kundenkarte): my-admin/public/formulare/unfallanzeige-schueler.pdf,
-- vorausgefüllt von my-admin/src/pdfFormulare.ts. Nur ein neuer Vorlagen-Datensatz,
-- keine Kundendaten.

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
    'Antrag Arbeitsschutzbrille',
    'Unfallanzeige Schüler'
  ));

insert into public.dokumentvorlage ("Name", "Kategorie", "Vorlagentext", "Aktiv")
select
  'Unfallanzeige für Schülerinnen und Schüler (DGUV U 1004)',
  'Unfallanzeige Schüler',
  'Hinweis: Der Text dieser Vorlage wird nicht verwendet. Das ausfüllbare PDF liegt unter my-admin/public/formulare/unfallanzeige-schueler.pdf und wird von my-admin/src/pdfFormulare.ts vorausgefüllt.',
  true
where not exists (
  select 1 from public.dokumentvorlage where "Kategorie" = 'Unfallanzeige Schüler'
);
