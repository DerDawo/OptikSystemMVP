-- Versicherungsart: Kombinationen mit privater Zusatzversicherung
alter type public.krankenversicherung add value if not exists 'Gesetzlich + private Zusatzversicherung';
alter type public.krankenversicherung add value if not exists 'Privat + private Zusatzversicherung';
