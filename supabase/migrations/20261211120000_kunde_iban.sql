-- Neues Feld "IBAN" in der Kundenkarte (z. B. für Erstattungen).
alter table public.kunde
  add column if not exists "IBAN" text;
