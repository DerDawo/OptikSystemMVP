-- Codierter Einkaufspreis je Brillenauftrag ("00" + Cent-Betrag ohne Komma)
alter table public.brille add column if not exists "EKCode" text;
