#!/bin/zsh
# Übernimmt den 2FA-Schlüssel aus der Zwischenablage in den Schlüsselbund
# und legt den passenden 6-stelligen Code in die Zwischenablage.
# Der Schlüssel wird nicht angezeigt.
set -e
schluessel=$(pbpaste | tr -d ' \t\r\n' | tr 'a-z' 'A-Z')
if ! print -r -- "$schluessel" | grep -Eq '^[A-Z2-7]{16,}=*$'; then
  echo "In der Zwischenablage steht kein 2FA-Schlüssel. Bitte den Schlüssel auf der OPTICA-Seite markieren und mit ⌘C kopieren."
  exit 1
fi
security add-generic-password -U -s unicorn-optica-totp -a uabruf-311600532 -w "$schluessel"
unset schluessel
code=$(~/.local/bin/node -e 'import("'"$HOME"'/code/OptikSystemMVP/tools/optica-abruf/abruf.mjs").then(async m=>{const {execFileSync}=await import("node:child_process");process.stdout.write(m.totp(execFileSync("security",["find-generic-password","-s","unicorn-optica-totp","-a","uabruf-311600532","-w"],{encoding:"utf8"})))})')
print -n -- "$code" | pbcopy
echo "Schlüssel gespeichert. Der Code liegt jetzt in der Zwischenablage:"
echo "→ In Safari ins Feld „One-time Code“ klicken, ⌘V, Gerätename UNICORN, Absenden (innerhalb von 30 Sekunden)."
