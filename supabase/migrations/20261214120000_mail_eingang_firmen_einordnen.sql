-- Posteingang service@: Mails von Firmen, Verbänden und Lieferanten sind
-- keine Kundenpost. Bisher eingegangene Mails nachträglich einordnen, wie es
-- die Edge Function mail-eingang ab jetzt tut (einordnen.ts):
--   * gefälschte ELSTER-/Finanzamt-Absender -> Spam
--   * "Anfrage" von einer Firmen-Domain ohne bekannten Kunden -> Sonstiges
-- Website-Formulare und Mails bekannter Kunden bleiben unverändert.

update public.mail_eingang
set "Kategorie" = 'Spam'
where "Quelle" = 'Mail'
  and kunde_id is null
  and "Kategorie" <> 'Spam'
  and regexp_replace(coalesce("Von_Name", '') || ' ' || coalesce("Betreff", ''),
                     '[­​-‏⁠﻿]', '', 'g')
      ~* '\m(elster|finanzamt)\M'
  and split_part(lower(btrim("Von")), '@', 2) !~ '(^|\.)(elster\.de|bzst\.de|bund\.de)$';

update public.mail_eingang
set "Kategorie" = 'Sonstiges'
where "Quelle" = 'Mail'
  and kunde_id is null
  and "Kategorie" = 'Anfrage'
  and split_part(lower(btrim("Von")), '@', 2) not in (
    'web.de', 'gmail.com', 'gmail.de', 'googlemail.com', 't-online.de', 'freenet.de', 'online.de',
    'icloud.com', 'me.com', 'mac.com', 'kabelmail.de', 'kabelmail.com', 'arcor.de', 'posteo.de',
    'posteo.net', 'mailbox.org', 'mail.de', 'email.de', 'vodafone.de', 'vodafonemail.de', '1und1.de',
    'ewe.net', 'magenta.de', 'nexgo.de', 'msn.com', 'proton.me', 'protonmail.com', 'tutanota.com',
    'tuta.io', 'unitybox.de', 'htp-tel.de', 'osnanet.de'
  )
  and split_part(lower(btrim("Von")), '@', 2) !~ '^(gmx|yahoo|ymail|outlook|hotmail|live|aol)\.[a-z]{2,3}(\.[a-z]{2})?$';
