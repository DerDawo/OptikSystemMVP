-- Posteingang info@: neue Rubrik "Spam". Die Empfangsfunktion mail-eingang
-- ordnet Mails dort ein, die Postmark als Spam bewertet oder die sich als
-- Bank/Paketdienst ausgeben, aber von einer fremden Adresse kommen. Spam
-- wird nicht gelöscht, erscheint aber nicht unter "Wichtig"/"Alle" und
-- zählt nicht in der Startseiten-Kachel.
--
-- Wie bei Newslettern gilt: Post von einem bekannten Kunden ist nie Spam.
-- Keine Änderung an vorhandenen Mails.

do $$
declare
  c record;
begin
  -- bisherige Prüfregel der Spalte "Kategorie" entfernen (Name vom System
  -- vergeben)
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.mail_eingang'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%"Kategorie"%'
  loop
    execute format('alter table public.mail_eingang drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.mail_eingang
  add constraint mail_eingang_kategorie_check check ("Kategorie" in (
    'Terminanfrage', 'Kontaktanfrage', 'Anamnesebogen', 'Anfrage',
    'Newsletter', 'Sonstiges', 'Spam'
  ));

create or replace function public.mail_eingang_kunde_finden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  treffer bigint[];
begin
  if new.kunde_id is null and nullif(btrim(new."Von"), '') is not null then
    select array_agg(k.id) into treffer
    from public.kunde k
    where lower(btrim(k."Email")) = lower(btrim(new."Von"));
    if coalesce(array_length(treffer, 1), 0) = 1 then
      new.kunde_id := treffer[1];
    end if;
  end if;
  -- Post von einem Kunden ist immer wichtig, auch wenn sie wie ein
  -- Newsletter, eine automatische Mail oder Spam aussieht
  if new.kunde_id is not null and new."Kategorie" in ('Newsletter', 'Sonstiges', 'Spam') then
    new."Kategorie" := 'Anfrage';
  end if;
  return new;
end;
$$;

revoke all on function public.mail_eingang_kunde_finden() from public, anon, authenticated;
