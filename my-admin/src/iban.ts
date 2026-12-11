// IBAN-Eingabe: Leerzeichen entfernen, Großbuchstaben, in Vierergruppen
// anzeigen. Gibt null zurück, wenn das Feld leer ist.
export const formatIban = (eingabe: string): string | null => {
  const roh = eingabe.replace(/\s+/g, "").toUpperCase();
  if (!roh) return null;
  return roh.replace(/(.{4})/g, "$1 ").trim();
};

// Prüfziffer (ISO 13616, Modulo 97)
export const ibanGueltig = (iban: string): boolean => {
  const roh = iban.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(roh)) return false;
  const umgestellt = (roh.slice(4) + roh.slice(0, 4)).replace(/[A-Z]/g, (c) =>
    String(c.charCodeAt(0) - 55),
  );
  let rest = 0;
  for (const ziffer of umgestellt) rest = (rest * 10 + Number(ziffer)) % 97;
  return rest === 1;
};
