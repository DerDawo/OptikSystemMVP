-- Fragebogen zum Termin per WhatsApp (Online-Terminanfragen).
--
-- Kunden können auf der Buchungsseite zustimmen, dass ihnen der leere
-- Fragebogen per WhatsApp geschickt wird. Bis die Geschäftsnummer bei Meta
-- angemeldet ist, sendet ein Mitarbeiter ihn mit einem Klick (Seite
-- "Online-Anfragen"). Danach übernimmt die Edge Function fragebogen-senden,
-- wenn fragebogen_automatisch eingeschaltet ist (Standard: aus).
--
-- Nur neue Spalten, bestehende Daten bleiben unverändert.

alter table public.buchung_anfrage
  add column if not exists whatsapp_einwilligung boolean not null default false,
  add column if not exists fragebogen_status text
    check (fragebogen_status in ('geoeffnet', 'angefordert', 'gesendet', 'fehler')),
  add column if not exists fragebogen_am timestamptz,
  add column if not exists fragebogen_fehler text;

comment on column public.buchung_anfrage.whatsapp_einwilligung is
  'Kunde hat auf der Buchungsseite dem Fragebogen per WhatsApp zugestimmt';
comment on column public.buchung_anfrage.fragebogen_status is
  'null = noch nicht gesendet; geoeffnet = WhatsApp mit Text geöffnet (von Hand senden); angefordert = Edge Function soll senden; gesendet; fehler';

alter table public.buchung_einstellung
  add column if not exists fragebogen_automatisch boolean not null default false;

-- Neuer Parameter p_whatsapp. Die alte Fassung muss weg, sonst gäbe es zwei
-- gleichnamige Funktionen und Aufrufe ohne p_whatsapp wären mehrdeutig. Dank
-- Standardwert funktionieren Aufrufe ohne p_whatsapp (Telefon-Assistent,
-- ältere Buchungsseite) weiter.
drop function if exists public.buchung_anfragen(bigint, timestamptz, text, text, text, text, text, boolean);

create or replace function public.buchung_anfragen(
  p_terminart_id bigint,
  p_start timestamptz,
  p_vorname text,
  p_nachname text,
  p_email text,
  p_telefon text,
  p_nachricht text,
  p_einwilligung boolean,
  p_whatsapp boolean default false
)
returns bigint
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_art buchung_terminart;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_telefon text := nullif(btrim(coalesce(p_telefon, '')), '');
  v_vorname text := btrim(coalesce(p_vorname, ''));
  v_nachname text := btrim(coalesce(p_nachname, ''));
  v_id bigint;
begin
  if not coalesce(p_einwilligung, false) then
    raise exception 'Bitte stimmen Sie der Verarbeitung Ihrer Angaben zu.';
  end if;
  if v_vorname = '' or v_nachname = '' or length(v_vorname) > 80 or length(v_nachname) > 80 then
    raise exception 'Bitte geben Sie Vor- und Nachnamen an.';
  end if;
  if v_email is null and v_telefon is null then
    raise exception 'Bitte geben Sie eine E-Mail-Adresse oder Telefonnummer an.';
  end if;
  if v_email is not null and (length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Die E-Mail-Adresse ist ungültig.';
  end if;
  if v_telefon is not null and (length(v_telefon) > 40 or v_telefon !~ '^[0-9 +()/-]{5,}$') then
    raise exception 'Die Telefonnummer ist ungültig.';
  end if;
  if length(coalesce(p_nachricht, '')) > 1000 then
    raise exception 'Die Nachricht ist zu lang (höchstens 1000 Zeichen).';
  end if;

  -- nacheinander prüfen und eintragen, damit zwei Kunden nicht gleichzeitig
  -- denselben Termin bekommen
  perform pg_advisory_xact_lock(hashtext('buchung_anfrage'));

  -- Missbrauch bremsen: je Kontakt höchstens 3 offene Anfragen, insgesamt
  -- höchstens 30 neue Anfragen pro Stunde
  if (select count(*) from buchung_anfrage
      where status = 'offen'
        and ((v_email is not null and lower(email) = v_email)
          or (v_telefon is not null and telefon = v_telefon))) >= 3 then
    raise exception 'Sie haben bereits mehrere offene Anfragen. Wir melden uns bei Ihnen.';
  end if;
  if (select count(*) from buchung_anfrage where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Gerade sind sehr viele Anfragen eingegangen. Bitte rufen Sie uns an.';
  end if;

  select * into v_art from buchung_terminart where id = p_terminart_id and aktiv;
  if v_art.id is null then
    raise exception 'Diese Terminart kann nicht online gebucht werden.';
  end if;
  if not exists (select 1 from buchung_freie_zeiten(p_terminart_id) f where f.start = p_start) then
    raise exception 'Dieser Termin ist leider nicht mehr frei. Bitte wählen Sie eine andere Uhrzeit.';
  end if;

  insert into buchung_anfrage (terminart_id, terminart, "Start", "Ende", vorname, nachname, email, telefon, nachricht,
                               whatsapp_einwilligung)
  values (v_art.id, v_art.name, p_start, p_start + make_interval(mins => v_art.dauer_min),
          v_vorname, v_nachname, v_email, v_telefon, nullif(btrim(coalesce(p_nachricht, '')), ''),
          coalesce(p_whatsapp, false) and v_telefon is not null)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.buchung_anfragen(bigint, timestamptz, text, text, text, text, text, boolean, boolean) from public;
grant execute on function public.buchung_anfragen(bigint, timestamptz, text, text, text, text, text, boolean, boolean) to anon, authenticated, service_role;
