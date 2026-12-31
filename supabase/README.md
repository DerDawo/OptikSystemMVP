# Supabase-Migrationen

Dieses Projekt nutzt Supabase (Postgres + PostgREST + RLS) als alleiniges
Backend für `my-admin` - es gibt keinen separaten Anwendungsserver. Das
Frontend spricht direkt über `ra-supabase` mit der REST-API eines der beiden
unten beschriebenen Projekte.

- Migrationsdateien: `supabase/migrations/*.sql`

## Zwei getrennte Supabase-Projekte: Dev und Prod

> Tracking-Issue: #104 (Dev/Prod-Trennung), umgesetzt in #79.

| | Projekt | Ref | Zweck |
|---|---|---|---|
| Dev | "Optik-System Dev" | `psxrxggwqlltfhfskeoa` | Lokale Entwicklung/Tests, enthält die Mock-/Testdaten aus #78 |
| Prod | "Optik-System Prod" | `cktdtojgrxskihihmnjm` | Live-Betrieb, ausschließlich echte Daten |

**Warum zwei Projekte statt Supabase Branching?** Supabase Branching
(persistente Branches eines einzigen Projekts) verursacht laufende Kosten
und setzt in der Regel einen kostenpflichtigen Organisations-Plan voraus.
Die Organisation `Optik-System` läuft auf dem **kostenlosen Plan**. Ein
zweites eigenständiges Projekt in derselben Organisation ist dagegen im
Rahmen des kostenlosen Kontingents möglich (`get_cost` liefert `0 USD/Monat`
für ein weiteres Projekt in dieser Organisation) und erfordert keine
Plan-Entscheidung. Nachteile gegenüber echtem Branching: kein automatischer
Migrations-Sync und kein `merge_branch`-Werkzeug zwischen den Projekten -
jede Migration muss manuell auf beiden Projekten angewendet werden (siehe
unten), und Schema-Drift zwischen Dev und Prod ist möglich, wenn das
vergessen wird (siehe #81/#95 unten - dasselbe Risiko bestand vorher schon
mit nur einem Projekt).

Das Dev-Projekt (`psxrxggwqlltfhfskeoa`) bestand bereits vor #79 und enthielt
ausschließlich Mock-/Testdaten (alle Kunden mit `@example.com`-Adressen,
`betrieb` leer) - es musste daher nicht bereinigt werden und dient
unverändert als Dev-Umgebung weiter. Das Prod-Projekt
(`cktdtojgrxskihihmnjm`) wurde neu angelegt und enthält **nur das Schema**
(alle Migrationen außer den `*_testdaten.sql`-Seeds), keine Testdaten.

## Migrationen werden automatisch angewendet (CI/CD, #100)

> Löst #81/#95 (vergessene manuelle Migration) dauerhaft: Das Anwenden ist
> seit #100 kein manueller Schritt mehr, sondern läuft automatisch per
> GitHub Actions.

Eine neue Datei unter `supabase/migrations/` ändert für sich genommen
**nichts** an der laufenden Datenbank - sie muss zusätzlich gegen das
jeweilige Projekt angewendet werden. Das übernehmen jetzt zwei Workflows:

- [`.github/workflows/supabase-migrate-dev.yml`](../.github/workflows/supabase-migrate-dev.yml):
  läuft bei jedem Push nach `dev`, der Dateien unter `supabase/migrations/`
  ändert, und wendet alle Migrationen (inkl. `*_testdaten.sql`) auf das
  Dev-Projekt (`psxrxggwqlltfhfskeoa`) an.
- [`.github/workflows/supabase-migrate-prod.yml`](../.github/workflows/supabase-migrate-prod.yml):
  läuft bei jedem Push nach `main`, der Dateien unter `supabase/migrations/`
  ändert, und wendet alle Migrationen **außer** `*_testdaten.sql` auf das
  Prod-Projekt (`cktdtojgrxskihihmnjm`) an - Testdaten-Migrationen werden
  vor dem `supabase db push` aus dem Checkout entfernt, sodass sie
  niemals nach Prod gelangen können (Details siehe Kommentar im Workflow;
  #101 kann die Testdaten-/Seed-Konvention darauf aufbauend weiter
  verfeinern).

Beide Workflows lassen sich zusätzlich manuell über "Run workflow"
(`workflow_dispatch`) in den GitHub Actions auslösen, z. B. um eine
frühere, verpasste Migration nachträglich anzuwenden.

**Benötigtes Secret:** `SUPABASE_ACCESS_TOKEN` - ein persönlicher Access
Token aus dem Supabase-Dashboard (Account-Icon → Access Tokens →
"Generate new token"). Muss vom Repo-Owner einmalig unter
Settings → Secrets and variables → Actions als Repository-Secret
hinterlegt werden (diese Session hat keinen Zugriff auf die
Repository-Settings, um das selbst zu tun). Ohne dieses Secret schlagen
beide Workflows beim Schritt `supabase link` fehl - das Fehlschlagen ist in
diesem Fall gewollt (Fail-Fast statt eines stillschweigend übersprungenen
Migrationsschritts wie bei #81/#95) und im Actions-Log klar erkennbar.

Alternativ (z. B. wenn das Secret noch nicht hinterlegt ist oder ein
sofortiger Eingriff nötig ist) bleibt das manuelle Anwenden per
Supabase-CLI oder MCP-Tool weiterhin möglich:

```bash
supabase link --project-ref psxrxggwqlltfhfskeoa   # oder cktdtojgrxskihihmnjm für Prod
supabase db push
```

oder über das Supabase-MCP-Tool (`apply_migration`).

**Migrationen, deren Dateiname `_testdaten.sql` enthält (Mock-/Testdaten,
siehe #78), gehören ausschließlich auf das Dev-Projekt, niemals auf
Prod.** Alle anderen Migrationen (Schema-Änderungen und "echte" Seeds wie
Standard-Dokumentvorlagen oder der Leistungskatalog) gehören auf beide
Projekte.

Trotz Automatisierung gilt weiterhin: **vor dem Schließen eines PRs, der
Dateien unter `supabase/migrations/` hinzufügt, prüfen, dass der
zugehörige `Supabase Migrate`-Workflow-Lauf erfolgreich war** (Tab
"Actions" im Repository, bzw. `list_migrations`-MCP-Tool zur Kontrolle auf
der Datenbank selbst), nicht nur dass die SQL-Datei im Repo liegt.

## Baseline-Migrationen (Tabellen aus der Zeit vor der Migrationsverwaltung)

`kunde`, `brille`, `glass`, `glastyp`, `fassung`, `zusatzleistung`,
`brille_hat_zusatzleistungen`, `kunde_leistet_zauzahlung_fuer_brille` und
`nachrichten` wurden ursprünglich über den Supabase Studio Table Editor
angelegt, bevor `supabase/migrations/` genutzt wurde. Beim Aufbau des neuen
Prod-Projekts aus `supabase/migrations/` (siehe unten) fiel auf, dass es
dafür bislang **keine eingecheckte Migration gab** - ein frisches Projekt
ließ sich also gar nicht allein aus dem Repo aufbauen. Das ist jetzt über
`20260101000000_baseline_genesis_schema.sql` und
`20260101000001_baseline_genesis_nachrichten.sql` nachgeholt (per
Introspektion des Dev-Projekts rekonstruiert, siehe Kommentare in den
Dateien). Beide Migrationen sind idempotent (`create table if not exists`)
und daher auch auf dem bestehenden Dev-Projekt anwendbar, ohne etwas zu
verändern.

## Neues Projekt (Dev oder Prod) von Grund auf aufbauen

```bash
supabase link --project-ref <project-ref>
supabase db push
```

wendet alle Migrationen in `supabase/migrations/` der Reihe nach an. Für ein
**Dev**-Projekt: alle Dateien anwenden (inkl. `*_testdaten.sql`, damit
Mock-Daten aus #78 vorhanden sind). Für ein **Prod**-Projekt: alle Dateien
**außer** `*_testdaten.sql` anwenden (z. B. einzeln über das
`apply_migration`-MCP-Tool, da die Supabase-CLI keine eingebaute
Möglichkeit hat, einzelne Migrationsdateien beim `db push` auszuschließen).

## Dev-Projekt zurücksetzen / neu befüllen

Da Dev ein eigenständiges Projekt (kein Branch) ist, gibt es kein
`branches reset`. Um Testdaten "sauber" neu aufzusetzen:

1. Betroffene Tabellen leeren (z. B. `truncate kunde, brille, kontaktlinse,
   termin, glaskatalog cascade;` - vorsichtig, das löscht alle Zeilen dieser
   Tabellen im Dev-Projekt) oder das komplette Projekt im Dashboard löschen
   und neu anlegen.
2. Alle Migrationen erneut anwenden (siehe "Neues Projekt aufbauen" oben,
   inkl. `*_testdaten.sql`).

## Client-Konfiguration (Dev vs. Prod)

`my-admin` liest die Verbindungsdaten ausschließlich aus den Env-Variablen
`VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY` (siehe
`my-admin/.env.example` und `my-admin/README.md`).

**Lokale Entwicklung** (Standard, gegen Dev):

```
VITE_SUPABASE_URL=https://psxrxggwqlltfhfskeoa.supabase.co
```

Publishable Key: per Dashboard (Projekt "Optik-System Dev" → Project
Settings → API Keys) oder MCP-Tool `get_publishable_keys` mit
`project_id: psxrxggwqlltfhfskeoa` ermitteln.

**Live-Deployment** (Vercel, gegen Prod):

```
VITE_SUPABASE_URL=https://cktdtojgrxskihihmnjm.supabase.co
```

Publishable Key: Dashboard (Projekt "Optik-System Prod") oder
`get_publishable_keys` mit `project_id: cktdtojgrxskihihmnjm`. Diese Werte
müssen in den Vercel-Projekteinstellungen (Environment Variables der
Produktions-Umgebung) hinterlegt werden - das ist manuell nachzuziehen, da
diese Session keinen Vercel-Zugriff hat.

Der Supabase-MCP-Server (`.mcp.json`) ist auf das Dev-Projekt
(`psxrxggwqlltfhfskeoa`) konfiguriert, da dieses den lokalen
Entwicklungs-Workflow abdeckt. Alle MCP-Tools (`apply_migration`,
`execute_sql`, `list_tables`, ...) akzeptieren aber eine `project_id` als
Parameter und können damit ebenso gegen das Prod-Projekt
(`cktdtojgrxskihihmnjm`) genutzt werden, ohne `.mcp.json` anzupassen.

## Passwort zurücksetzen: Redirect URLs freigeben

„Passwort vergessen?“ auf der Login-Seite schickt eine Mail, deren Link auf
`auth-callback.html` neben der gerade geöffneten App zeigt (z. B.
`https://<app>/auth-callback.html`, siehe `my-admin/src/authProvider.tsx`).
Die Seite reicht die Tokens an `#/set-password` weiter, wo das neue Passwort
gesetzt wird. Supabase akzeptiert diese Adresse nur, wenn sie freigegeben ist -
sonst leitet der Link auf die Site URL und das Zurücksetzen schlägt fehl.

Einmalig je Projekt im Dashboard unter **Authentication → URL Configuration →
Redirect URLs** eintragen (wird nicht über Migrationen gesteuert):

| Projekt | Redirect URLs |
|---|---|
| Dev (`psxrxggwqlltfhfskeoa`) | `http://localhost:5173/auth-callback.html` (Vite-Standardport) und die Vercel-Previews, z. B. `https://*-<vercel-team>.vercel.app/**` |
| Prod (`cktdtojgrxskihihmnjm`) | `https://<produktions-domain>/auth-callback.html` |

Die Mail-Vorlage („Reset Password“) bleibt unverändert, der Rücksprung kommt
aus dem `redirectTo` der Anfrage.

## Edge-Function-Secrets: getrennt für Dev und Prod

> **Aktuell nicht nötig:** Die Oberfläche versendet Nachrichten derzeit nicht
> über die Edge Functions, sondern öffnet die passende App (Mail-Programm,
> SMS, WhatsApp) mit vorausgefüllter Nachricht (`buildExternalMessageUrl` in
> `my-admin/src/messaging.ts`). Die Secrets unten werden erst gebraucht, wenn
> der Versand später wieder direkt aus der App ohne Medienbruch laufen soll.

> Tracking-Issue: #104 (Dev/Prod-Trennung), dieser Abschnitt setzt #102 um.

Die drei Edge Functions unter `supabase/functions/` (`send-email` via
Resend, `send-sms` via Twilio, `send-whatsapp` via WhatsApp Cloud API)
lösen echte, teils kostenpflichtige Aktionen bei externen Anbietern aus.
Ihre Zugangsdaten werden als **Function-Secrets** hinterlegt
(`Deno.env.get(...)` im jeweiligen `index.ts`). Diese Secrets sind
**projektgebunden, nicht projektübergreifend geteilt**: Ein Secret, das auf
dem Dev-Projekt (`psxrxggwqlltfhfskeoa`) gesetzt ist, existiert nicht
automatisch auf dem Prod-Projekt (`cktdtojgrxskihihmnjm`) und umgekehrt.
Jedes Secret muss also **separat auf beiden Projekten** gesetzt werden -
und zwar mit unterschiedlichen Werten (Dev: Sandbox/Test, Prod: echt),
siehe unten.

### Benötigte Secrets je Function

| Function | Secret | Pflicht |
|---|---|---|
| `send-email` (Resend) | `RESEND_API_KEY` | ja |
| `send-email` (Resend) | `RESEND_FROM_ADDRESS` | ja |
| `send-sms` (Twilio) | `TWILIO_ACCOUNT_SID` | ja |
| `send-sms` (Twilio) | `TWILIO_AUTH_TOKEN` | ja |
| `send-sms` (Twilio) | `TWILIO_FROM_NUMBER` | ja |
| `send-whatsapp` (WhatsApp Cloud API) | `WHATSAPP_ACCESS_TOKEN` | ja |
| `send-whatsapp` (WhatsApp Cloud API) | `WHATSAPP_PHONE_NUMBER_ID` | ja |
| `send-whatsapp` (WhatsApp Cloud API) | `WHATSAPP_API_VERSION` | nein (Default `v21.0`) |
| alle drei, optional (siehe unten) | `DEV_ALLOWED_RECIPIENTS` | nein |
| `begruendung-vorschlagen` (Claude API, siehe unten) | `ANTHROPIC_API_KEY` | ja |
| `google-kalender` (Termin-Abgleich, siehe unten) | `GOOGLE_KALENDER_ICS_URL` | ja |
| `whatsapp-agent` (WhatsApp-Assistent, siehe unten) | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | ja |
| `whatsapp-agent` | `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | ja |
| `whatsapp-agent` | `ANTHROPIC_API_KEY` | ja |
| `fragebogen-senden` (Fragebogen zum Termin, siehe unten) | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_FRAGEBOGEN_VORLAGE`, `FRAGEBOGEN_URL` | ja |
| `fundus-import` (Funduskamera DRSplus, siehe `tools/fundus-import/README.md`; Deploy mit `--no-verify-jwt`) | `FUNDUS_IMPORT_TOKEN` | ja (mind. 32 Zeichen) |

Namen und Pflicht-Status sind direkt aus den `Deno.env.get(...)`-Aufrufen
im jeweiligen `supabase/functions/*/index.ts` abgelesen - bei Änderungen an
einer Function diese Tabelle mitpflegen.

### Secrets setzen

Getrennt pro Projekt per Supabase-CLI:

```bash
supabase secrets set --project-ref psxrxggwqlltfhfskeoa \
  RESEND_API_KEY=... RESEND_FROM_ADDRESS=... \
  TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM_NUMBER=... \
  WHATSAPP_ACCESS_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=...

supabase secrets set --project-ref cktdtojgrxskihihmnjm \
  RESEND_API_KEY=... RESEND_FROM_ADDRESS=... \
  TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM_NUMBER=... \
  WHATSAPP_ACCESS_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=...
```

oder im Supabase-Dashboard je Projekt unter "Edge Functions" → "Secrets".
`supabase secrets list --project-ref <ref>` zeigt die gesetzten
Secret-**Namen** (nicht die Werte) zur Kontrolle. Diese Session hat keinen
authentifizierten Zugriff auf den Supabase-MCP-Server, um den aktuellen
Stand der Secrets auf beiden Projekten selbst zu prüfen - das muss der
Repo-Owner einmalig manuell verifizieren (z. B. mit obigem
`secrets list`-Befehl je Projekt).

### Dev nutzt ausschließlich Sandbox-/Test-Zugangsdaten

Ziel: Ein Testlauf auf Dev kann **niemals** eine echte Nachricht an einen
echten Kunden auslösen. Das Dev-Projekt (`psxrxggwqlltfhfskeoa`) erhält
daher bewusst andere Werte als Prod:

- **Twilio**: [Test-Credentials](https://www.twilio.com/docs/iam/test-credentials)
  verwenden (Twilio-Konsole → Account → API keys & tokens → "Test
  credentials" - sehen wie echte Live-Keys aus, sind aber nicht
  abrechenbar und lösen keine echten SMS aus) oder alternativ ein
  Twilio-Trial-Konto mit einer Testrufnummer, dessen Versand ohnehin auf
  vorher verifizierte Empfängernummern beschränkt ist. `TWILIO_FROM_NUMBER`
  des Dev-Secrets entsprechend auf die Test-/Trial-Nummer setzen, niemals
  auf die produktive Absendernummer.
- **Resend**: Für Dev einen eigenen Resend-API-Key mit eigener,
  klar erkennbarer Absenderadresse verwenden (z. B. eine eigene
  Test-Subdomain) oder einen Key, dessen Domain bewusst nicht verifiziert
  ist - Resend liefert dann ausschließlich an die im Resend-Konto
  hinterlegte Account-Owner-Adresse aus. Empfehlung: ein festes, nur
  intern gelesenes Test-Postfach als einzig erreichbares Ziel in Dev
  etablieren, unabhängig von der Empfängeradresse im Request.
- **WhatsApp Cloud API**: Im Meta-App-Dashboard steht pro App eine
  kostenlose [Test-Rufnummer](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)
  bereit, die nur an vorher im Dashboard hinterlegte Test-Empfänger senden
  kann (max. 5, müssen einzeln per Code verifiziert werden).
  `WHATSAPP_PHONE_NUMBER_ID` des Dev-Secrets auf diese Test-Nummer setzen,
  nicht auf die produktive Nummer.

**Die eigentlichen Sandbox-/Test-Zugangsdaten müssen manuell in den
jeweiligen Anbieter-Dashboards (Twilio, Resend, Meta) erzeugt und
anschließend wie oben beschrieben als Dev-Secrets gesetzt werden.** Das ist
reine Konto-Konfiguration bei Drittanbietern, für die diese Session keinen
Zugriff hat - technisch ist mit dieser Dokumentation und dem Allowlist-Guard
unten alles vorbereitet, um sie direkt einzutragen.

### Zusätzliche Absicherung: Empfänger-Allowlist für Dev (optional)

Als zusätzliches technisches Sicherheitsnetz - unabhängig davon, ob die
Sandbox-Zugangsdaten oben schon eingerichtet sind - unterstützen alle drei
Functions ein optionales Secret `DEV_ALLOWED_RECIPIENTS`: eine
kommagetrennte Liste erlaubter Empfänger (exakte E-Mail-Adressen bzw.
Telefonnummern im E.164-Format, z. B. `+491701234567`). Ist dieses Secret
gesetzt, wird jeder Versand an einen nicht gelisteten Empfänger mit `403`
abgelehnt, **bevor** der jeweilige Anbieter (Resend/Twilio/Meta) überhaupt
kontaktiert wird. Ist das Secret **nicht** gesetzt (Standard, auch auf
Prod), ändert sich am bisherigen Verhalten nichts.

Empfehlung: auf dem Dev-Projekt setzen, z. B.

```bash
supabase secrets set --project-ref psxrxggwqlltfhfskeoa \
  DEV_ALLOWED_RECIPIENTS="test@example.com,+15005550006"
```

Auf dem Prod-Projekt (`cktdtojgrxskihihmnjm`) **nicht setzen**.

## KI-Vorschläge für Begründungen (`begruendung-vorschlagen`)

Im Formulare-Dialog der Brillenkartei gibt es bei den Anträgen (Zuschuss,
Sozialamt) und beim Erprobungsprotokoll ein Feld "Begründung" mit dem Knopf
"Mit KI vorschlagen". Er ruft die Edge Function
`supabase/functions/begruendung-vorschlagen` auf, die mit Claude
(`claude-opus-5-5`) einen Textvorschlag formuliert. Der Text landet im Feld
und wird vor dem Druck geprüft und angepasst.

**Datenschutz:** Übertragen werden nur pseudonymisierte Angaben - Alter in
Jahren, Brillenart, Messwerte, Diagnose und Beruf (`kiBegruendung.ts`,
Test in `kiBegruendung.test.ts`). Namen, Adressen, Geburtsdaten, Versicherten-
und Kundennummern verlassen das System nicht; die Function übernimmt zusätzlich
nur die erlaubten Felder. Diagnose und Messwerte sind dennoch Gesundheitsdaten:
vor dem Einsatz den Auftragsverarbeitungsvertrag (Data Processing Addendum) mit
Anthropic abschließen und die Datenschutzerklärung ergänzen.

**Einrichtung je Projekt** (Edge Functions werden nicht per CI deployt):

```bash
supabase secrets set --project-ref psxrxggwqlltfhfskeoa ANTHROPIC_API_KEY=...
supabase functions deploy begruendung-vorschlagen --project-ref psxrxggwqlltfhfskeoa
```

(für Prod mit `cktdtojgrxskihihmnjm`). Ohne Secret antwortet die Function mit
"KI-Vorschläge sind nicht eingerichtet." - die Formulare funktionieren
weiter, nur ohne Vorschlag. Aufrufen können sie nur angemeldete Nutzer
(JWT-Prüfung der Edge Functions). Kosten: ein Vorschlag liegt bei wenigen
Cent.

## Taste „Sicherung jetzt starten“ (`datensicherung-starten`)

Einstellungen → Datensicherung zeigt den Stand der nächtlichen verschlüsselten
Sicherung (privates Repo `ulmrobert/optik-datensicherung`) und startet sie auf
Knopfdruck. Die Function prüft `public.ist_inhaber()`; nur der Inhaber kann sie
benutzen. Der GitHub-Token bleibt als Secret auf dem Server.

Einrichtung (nur Prod):

1. **GitHub-Token** anlegen: github.com → Settings → Developer settings →
   Fine-grained tokens → Generate new token. Repository access: *Only select
   repositories* → `optik-datensicherung`. Permissions → Repository →
   **Actions: Read and write**. Ablaufdatum notieren.
2. **Secret** setzen (Supabase → Prod → Edge Functions → Secrets):
   `SICHERUNG_GITHUB_TOKEN` = der Token. Optional `SICHERUNG_REPO` und
   `SICHERUNG_WORKFLOW` (Standard `ulmrobert/optik-datensicherung`,
   `datensicherung.yml`).
3. **Function bereitstellen**:
   `supabase functions deploy datensicherung-starten --project-ref cktdtojgrxskihihmnjm`

Ohne Secret zeigt die Karte „Die Sicherungs-Taste ist noch nicht
eingerichtet“; der Download darunter funktioniert weiter.

## Echtdaten aus dem Altsystem Prisma übernehmen (#80)

> Tracking-Issue: #104 (Dev/Prod-Trennung), Schritt 8 von 8.

Prod wurde ohne Testdaten aufgebaut (siehe oben) und erhält die echten Daten
einmalig aus einer Datensicherung des bisherigen Programms **Prisma (AOWin)**:

- `prismadb/backupN.dat` - PostgreSQL-Dump (custom format) der Prisma-Datenbank
- `Resource/prisma/glaspreise/<Hersteller>/` - SF6-Glaskataloge

Das Werkzeug
[`scripts/prisma_import/prisma_import.py`](scripts/prisma_import/prisma_import.py)
liest beides direkt (ohne `pg_restore`) und schreibt in **einer Transaktion**:

| Prisma | Ziel |
|---|---|
| `kunden` | `kunde` (id = Prisma-Kundennummer; Straße/Hausnummer und PLZ/Ort getrennt; Memo -> `Notizen`) |
| `brillen` | `brille` + `fassung` + `glastyp` + `glass` (links/rechts); Leistungen, Kassenabrechnung, Merkmale -> `Notizen` |
| `cl` | `kontaktlinse` |
| SF6-Kataloge | `glashersteller`, `glaskatalog`, `glaskatalog_option`, `glaskatalog_hat_option` |
| - | `betrieb` (Name, IK-Nummer, Präqualifizierung) |

Festgelegte Regeln:

- Prisma-Filiale 999 (gelöschte Datensätze) wird mit übernommen und in den
  Notizen als gelöscht markiert.
- Alle übernommenen Aufträge gelten als **bezahlt** (sonst erschienen
  Tausende Altaufträge in der Mahnungen-Übersicht). Die Auftragssumme wird
  aus Prisma übernommen; `brille_calc_summe_trigger` ist dafür nur während
  des Imports deaktiviert, weil die Leistungen als Freitext ohne
  Katalogbezug vorliegen. Seit #131 steht die Differenz zwischen
  Prisma-Summe und Einzelposten in `brille."WeitereLeistungen"`; die
  Summenberechnung zählt sie mit, und die Belege zeigen sie als eigene
  Position. Eine spätere Bearbeitung ändert die Summe daher nicht mehr.
- Glas-Auftragsstatus `abgeholt`; Aufträge der letzten 60 Tage `bestellt` bzw.
  `zu bestellen` je nach Prisma-Bestellkennzeichen (`glbest` J/F).
- Termine: In Prisma leer, es wird nichts übernommen.
- SF6-Preise werden nur aus dem verifizierten Preislayout (POL, SF6 6.10,
  `LensPrice.dat` 69 / `OptionsPrice.dat` 53 Zeichen breit) übernommen.
  Kataloge mit anderem Layout werden ohne Preise importiert, statt falsche
  Preise zu speichern.

Voraussetzungen: Migration `20261010120000_kunde_notizen_anrede_optional.sql`
ist auf Prod angewendet, Prod enthält noch keine Kunden/Aufträge (das
Werkzeug bricht sonst ab), Python-Paket `pg8000` (`pip3 install --user pg8000`).

```bash
# 1. Probelauf: importiert, prüft und rollt alles zurück
python3 supabase/scripts/prisma_import/prisma_import.py \
  --dump "<Sicherung>/prismadb/backup4.dat" \
  --sf6-dir "<Sicherung>/Resource/prisma/glaspreise" \
  --project-ref cktdtojgrxskihihmnjm

# 2. Wenn der Probelauf passt: dasselbe mit --commit
```

Das Datenbank-Passwort (Dashboard -> Project Settings -> Database) wird
abgefragt und nirgends gespeichert. Verbindung über den Session-Pooler
(`aws-1-eu-west-1.pooler.supabase.com`, die direkte Datenbank-Adresse ist nur
per IPv6 erreichbar). **Dump und Kataloge enthalten echte Kunden- und
Gesundheitsdaten und gehören nie ins Repository.**

Rückgängig machen (nur direkt nach dem Import, solange noch nicht in der App
gearbeitet wurde):

```sql
truncate public.kunde, public.brille, public.glass, public.glastyp,
  public.fassung, public.kontaktlinse restart identity cascade;
```

Einzelne SF6-Kataloge lassen sich auch ohne Prisma als SQL erzeugen
(`scripts/sf6_to_sql.py KATALOG.ZIP AUSGABE_VERZEICHNIS`) und im SQL Editor
ausführen.

## WhatsApp-Assistent (Edge Function `whatsapp-agent`)

Eingehende WhatsApp-Nachrichten an den Firmen-Account erscheinen im Menü
**WhatsApp**. Claude schreibt zu jeder Nachricht einen Antwortvorschlag.
Öffnungszeiten und den Auftragsstatus (nur wenn die WhatsApp-Nummer genau zu
einem Kunden passt) beantwortet der Assistent selbst, solange der Schalter
auf der Seite an ist. Alles andere sendet ein Mitarbeiter mit einem Klick.
Wissen und Öffnungszeiten kommen aus denselben Tabellen wie beim
Telefon-Assistenten. Tabellen: `whatsapp_nachricht`, `whatsapp_einstellung`
(Migration `20261206210000_whatsapp_assistent.sql`).

**Einrichtung (je Projekt, zuerst Dev mit der Test-Nummer von Meta)**

1. Meta-App mit dem Produkt WhatsApp (developers.facebook.com). Für die echte
   Nummer, die weiter in der WhatsApp-Business-App laufen soll, die Nummer
   per „Coexistence“ (Embedded Signup, Option „WhatsApp Business App
   verbinden“) anbinden.
2. Secrets setzen und bereitstellen:
   ```sh
   supabase secrets set --project-ref <ref> \
     WHATSAPP_ACCESS_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=... \
     WHATSAPP_APP_SECRET=<App-Geheimnis> WHATSAPP_VERIFY_TOKEN=<frei gewählt> \
     ANTHROPIC_API_KEY=...
   supabase functions deploy whatsapp-agent --no-verify-jwt --project-ref <ref>
   ```
3. Meta-App → WhatsApp → Konfiguration → Webhook:
   URL `https://<ref>.supabase.co/functions/v1/whatsapp-agent`, Verify-Token
   wie `WHATSAPP_VERIFY_TOKEN`. Felder `messages` und (bei Coexistence)
   `smb_message_echoes` abonnieren.

Hinweise: Freier Text geht nur innerhalb von 24 Stunden nach der letzten
Kundennachricht. Kundennachrichten gehen zur Antwort an die Claude-API;
Meta und Anthropic gehören ins Verzeichnis der Verarbeitungstätigkeiten, und
WhatsApp gehört in die Datenschutzerklärung.

## Fragebogen zum Termin per WhatsApp (Edge Function `fragebogen-senden`)

Kunden, die auf der Buchungsseite zustimmen, bekommen den leeren Fragebogen
(`my-admin/public/formulare/fragebogen-termin.pdf`, Quelle
`my-admin/scripts/fragebogen-termin.html`) per WhatsApp.

**Ohne Meta-Anmeldung** (jetziger Stand): Der Knopf „Fragebogen per WhatsApp“
unter **Online-Anfragen** öffnet WhatsApp mit fertigem Text und Link, gesendet
wird von Hand. Dafür ist nichts einzurichten.

**Automatisch**, sobald die Geschäftsnummer bei Meta angemeldet ist:

1. Vorlage bei Meta einreichen (WhatsApp Manager → Nachrichtenvorlagen):
   Name `fragebogen_termin`, Kategorie „Dienstleistung/Utility“, Sprache
   Deutsch (`de`), Kopfzeile **Dokument**, Text:

   > Guten Tag {{1}}, vielen Dank für Ihre Terminanfrage. Den Termin bestätigen
   > wir Ihnen gesondert. Damit wir uns gut vorbereiten können, schicken wir
   > Ihnen einen kurzen Fragebogen. Bitte drucken Sie ihn aus und bringen Sie
   > ihn ausgefüllt zum Termin mit. Bitte senden Sie uns keine Angaben zu Ihrer
   > Gesundheit per WhatsApp. Ihr Team von Augenoptik Ulm
2. Secrets setzen und bereitstellen (zuerst Dev mit der Test-Nummer):
   ```sh
   supabase secrets set --project-ref <ref> \
     WHATSAPP_ACCESS_TOKEN=... WHATSAPP_PHONE_NUMBER_ID=... \
     WHATSAPP_FRAGEBOGEN_VORLAGE=fragebogen_termin \
     FRAGEBOGEN_URL=https://optik-system-mvp.vercel.app/formulare/fragebogen-termin.pdf
   supabase functions deploy fragebogen-senden --no-verify-jwt --project-ref <ref>
   ```
3. Zeitplan (jede Minute) im SQL-Editor, `pg_cron` und `pg_net` wie beim
   Google-Kalender:
   ```sql
   select cron.schedule(
     'fragebogen-senden',
     '* * * * *',
     $$ select net.http_post(
          url := 'https://<ref>.supabase.co/functions/v1/fragebogen-senden',
          headers := '{"Content-Type": "application/json"}'::jsonb,
          body := '{}'::jsonb
        ) $$
   );
   ```
   Abschalten: `select cron.unschedule('fragebogen-senden');`
4. In Vercel `VITE_WHATSAPP_CLOUD_API=true` setzen, danach unter
   **Online-Anfragen → Einstellungen** den Schalter „Fragebogen bei neuen
   Anfragen automatisch per WhatsApp senden“ einschalten.

## CI / automatisierte Umgebungen

Umgesetzt in #100: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)
führt Lint/Typecheck/Test/Build von `my-admin` auf jedem PR und Push nach
`dev`/`main` aus (keine Datenbankverbindung nötig, siehe Workflow). Das
automatische Anwenden der Migrationen auf Dev bzw. Prod ist oben unter
"Migrationen werden automatisch angewendet (CI/CD, #100)" beschrieben.

## Git-Branch-Strategie (Code-Ebene)

Die hier beschriebene Trennung der Supabase-Projekte hat ein Gegenstück auf
Git-Ebene (Branch `dev` als Standard-PR-Ziel, `main` geschützt als
Produktiv-Branch, Promotion-Workflow `dev` → `main`): siehe
[`CONTRIBUTING.md`](../CONTRIBUTING.md) im Repository-Root (#97).

## Google-Kalender-Abgleich (Edge Function `google-kalender`)

Übernimmt die Termine eines Google-Kalenders in `termin` (Terminliste,
Terminkalender, Dashboard): Zeitraum 30 Tage zurück bis 12 Monate voraus,
Kunde über Vor-/Nachname im Titel (sonst "Kunde offen"), in Google
gelöschte/abgesagte Termine werden entfernt, Serientermine (RRULE) werden
nicht übernommen. Stand des letzten Abgleichs in `kalender_abgleich`.

1. **iCal-Adresse holen** (wer den Google-Kalender besitzt): Google Kalender
   im Browser → Zahnrad → Einstellungen → links den Kalender wählen →
   "Kalender integrieren" → **"Privatadresse im iCal-Format"** kopieren.
   Die Adresse ist geheim (wer sie kennt, sieht alle Termine): nicht in
   Chat, Issues, Commits oder Dateien einfügen.
2. **Secret setzen** (Supabase-Dashboard, Prod-Projekt
   `cktdtojgrxskihihmnjm`): Edge Functions → Secrets → Add new secret →
   Name `GOOGLE_KALENDER_ICS_URL`, Wert = die kopierte Adresse → Save.
3. **Function bereitstellen**: `supabase functions deploy google-kalender
   --project-ref cktdtojgrxskihihmnjm --no-verify-jwt`. Ohne JWT-Prüfung,
   damit pg_cron sie aufrufen kann; sie gibt nur Zählwerte zurück und
   überspringt Aufrufe innerhalb von 60 Sekunden nach dem letzten Abgleich.
4. **Zeitplan (alle 15 Minuten)** im SQL-Editor des Prod-Projekts:

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select cron.schedule(
     'google-kalender-abgleich',
     '*/15 * * * *',
     $$ select net.http_post(
          url := 'https://cktdtojgrxskihihmnjm.supabase.co/functions/v1/google-kalender',
          headers := '{"Content-Type": "application/json"}'::jsonb,
          body := '{}'::jsonb
        ) $$
   );
   ```

   Abschalten: `select cron.unschedule('google-kalender-abgleich');`

In der App startet "Mit Google abgleichen" (Terminliste, Terminkalender)
einen Abgleich sofort.
