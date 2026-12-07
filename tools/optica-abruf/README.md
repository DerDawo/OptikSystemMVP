# OPTICA-Abruf

Lädt die Monatsabrechnungen aus dem MeinOptica-Abrechnungsarchiv automatisch herunter.
Läuft nur lokal auf dem optikserver.

- **Benutzer:** eigener MeinOptica-Benutzer `uabruf-311600532` mit der Rolle *Steuerberater/in*. Diese Rolle darf nur das Abrechnungsarchiv sehen.
- **Zugangsdaten:** stehen nur im macOS-Schlüsselbund, eingetragen vom Inhaber selbst:
  - Dienst `unicorn-optica`: Passwort
  - Dienst `unicorn-optica-totp`: 2FA-Schlüssel des Geräts „Unicorn“
- **Ablage:** `~/Documents/Privat-Vertraulich/OPTICA/<Jahr>/OPTICA_<Monat>_<AbrechnungsId>_<Art>.zip`. Bereits vorhandene Dateien werden übersprungen.
- **Zeitplan:** jeden Montag um 7:30 Uhr über `~/Library/LaunchAgents/de.augenoptik-ulm.optica-abruf.plist`.
- **Protokoll:** `~/Library/Logs/unicorn-optica-abruf.log`.

```bash
node abruf.mjs            # neue ZIPs der letzten 2 Jahre laden
node abruf.mjs --liste    # nur anmelden und auflisten
node abruf.mjs --jahre 5  # weiter zurückschauen
```

Die ZIPs liest man in UNICORN unter **OPTICA → Unterlagen einlesen** ein, wahlweise einzeln oder als ganzen Ordner.

## 2FA neu einrichten

1. Als `uabruf-311600532` angemeldet diese Seite in Safari öffnen:
   `https://auth.optica.de/auth/realms/kuop-portal/protocol/openid-connect/auth?client_id=kuop-portal-ui&redirect_uri=https%3A%2F%2Fkuop.optica.de%2Fkuop-ui%2F&response_type=code&scope=openid&kc_action=CONFIGURE_TOTP&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`
2. Auf „QR-Code nicht scannen?“ klicken und den Schlüssel kopieren.
3. `./2fa-einrichten.sh` ausführen und den Code aus der Zwischenablage mit Gerätename `Unicorn` absenden.

`codepruefung.mjs` zeigt den aktuellen Code zum Vergleich mit einer Authenticator-App an.

Hinweis: OPTICA nimmt jeden 2FA-Code nur einmal an. Das Programm wartet deshalb bei Bedarf auf das nächste 30-Sekunden-Fenster.
