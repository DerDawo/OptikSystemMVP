#!/usr/bin/env node
// OPTICA-Abruf: meldet sich als eigener MeinOptica-Benutzer an (Keycloak, Passwort + TOTP)
// und lädt neue Abrechnungs-ZIPs aus dem Abrechnungsarchiv.
//
// Läuft nur lokal auf dem optikserver. Passwort und 2FA-Schlüssel kommen aus dem
// macOS-Schlüsselbund (Dienste `unicorn-optica` und `unicorn-optica-totp`) und werden
// nie ausgegeben oder gespeichert. Ziel: ~/Documents/Privat-Vertraulich/OPTICA/<Jahr>/
//
// Aufruf:
//   node abruf.mjs            neue ZIPs der letzten 2 Jahre laden
//   node abruf.mjs --liste    nur anmelden und auflisten, nichts laden
//   node abruf.mjs --jahre 5  weiter zurück schauen

import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, renameSync, appendFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const BENUTZER = process.env.OPTICA_BENUTZER ?? "uabruf-311600532";
const AUTH = "https://auth.optica.de/auth/realms/kuop-portal/protocol/openid-connect";
const CLIENT_ID = "kuop-portal-ui";
const REDIRECT_URI = "https://kuop.optica.de/kuop-ui/#/dashboard/landing-page";
const API = "https://kuop.optica.de/kuop-ui/";
const ZIEL = join(homedir(), "Documents", "Privat-Vertraulich", "OPTICA");
const LOG = join(homedir(), "Library", "Logs", "unicorn-optica-abruf.log");

const args = process.argv.slice(2);
const NUR_LISTE = args.includes("--liste");
const jIdx = args.indexOf("--jahre");
const JAHRE = jIdx >= 0 ? Math.max(1, parseInt(args[jIdx + 1], 10) || 2) : 2;

function log(msg) {
  const zeile = `${new Date().toISOString()} ${msg}`;
  console.log(zeile);
  try { appendFileSync(LOG, zeile + "\n"); } catch { /* Log ist optional */ }
}

function ausSchluesselbund(dienst) {
  try {
    return execFileSync("security", ["find-generic-password", "-s", dienst, "-a", BENUTZER, "-w"], {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).replace(/\n$/, "");
  } catch {
    throw new Error(`Schlüsselbund-Eintrag „${dienst}“ für ${BENUTZER} fehlt.`);
  }
}

// ---- TOTP (RFC 6238, SHA1, 6 Stellen, 30 s) ----
function base32(text) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const s = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, wert = 0;
  const out = [];
  for (const c of s) {
    wert = (wert << 5) | alpha.indexOf(c);
    bits += 5;
    if (bits >= 8) { out.push((wert >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}
export function totp(geheimnis, zeit = Date.now()) {
  const schluessel = base32(geheimnis);
  if (schluessel.length < 10) throw new Error("2FA-Schlüssel im Schlüsselbund sieht ungültig aus.");
  const zaehler = Buffer.alloc(8);
  zaehler.writeBigUInt64BE(BigInt(Math.floor(zeit / 1000 / 30)));
  const h = createHmac("sha1", schluessel).update(zaehler).digest();
  const o = h[h.length - 1] & 0xf;
  const n = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}

// ---- kleine Cookie-Verwaltung für den Keycloak-Login ----
const cookies = new Map();
function merkeCookies(res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [paar] = c.split(";");
    const i = paar.indexOf("=");
    const name = paar.slice(0, i).trim();
    const wert = paar.slice(i + 1).trim();
    if (wert) cookies.set(name, wert); else cookies.delete(name);
  }
}
const cookieHeader = () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");

async function hole(url, opts = {}) {
  const res = await fetch(url, { ...opts, redirect: "manual", headers: { ...(opts.headers ?? {}), Cookie: cookieHeader() } });
  merkeCookies(res);
  return res;
}
const entities = (s) => s.replace(/&amp;/g, "&").replace(/&#x3D;/g, "=").replace(/&#61;/g, "=");

function formular(html) {
  const m = html.match(/<form[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/i);
  if (!m) return null;
  const felder = [...m[2].matchAll(/<input[^>]*name="([^"]+)"[^>]*>/gi)].map((x) => x[1]);
  return { action: entities(m[1]), felder };
}
function fehlertext(html) {
  const m = html.match(/class="[^"]*(?:alert|kc-feedback|error)[^"]*"[^>]*>([\s\S]{0,400}?)<\/(?:span|div|p)>/i);
  return m ? m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
}
function codeAus(location) {
  const u = new URL(location, REDIRECT_URI);
  const teile = new URLSearchParams(u.hash.includes("?") ? u.hash.split("?")[1] : u.hash.replace(/^#[^&]*&?/, ""));
  return u.searchParams.get("code") ?? teile.get("code") ?? new URLSearchParams(u.hash.slice(1)).get("code");
}

// OPTICA nimmt jeden 2FA-Code nur einmal an. Liegt der letzte Abruf im selben 30-s-Fenster
// oder läuft das Fenster gleich ab, auf das nächste warten.
const FENSTER_DATEI = join(homedir(), "Library", "Caches", "unicorn-optica-letztes-fenster");
async function frischesCodeFenster() {
  const fenster = () => Math.floor(Date.now() / 30000);
  let letztes = -1;
  try { letztes = parseInt(readFileSync(FENSTER_DATEI, "utf8"), 10); } catch { /* erster Lauf */ }
  const restMs = 30000 - (Date.now() % 30000);
  if (fenster() === letztes || restMs < 3000) await new Promise((r) => setTimeout(r, restMs + 1000));
  try { writeFileSync(FENSTER_DATEI, String(fenster())); } catch { /* optional */ }
  return Date.now();
}

export async function anmelden() {
  const passwort = ausSchluesselbund("unicorn-optica");
  const geheimnis = ausSchluesselbund("unicorn-optica-totp");

  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const p = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: "code", response_mode: "fragment",
    scope: "openid", state: randomBytes(12).toString("hex"), nonce: randomBytes(12).toString("hex"),
    code_challenge: challenge, code_challenge_method: "S256",
  });

  let res = await hole(`${AUTH}/auth?${p}`);
  let html = await res.text();
  let form = formular(html);
  if (!form || !form.felder.includes("username")) throw new Error(`Anmeldeseite nicht erkannt (HTTP ${res.status}).`);

  res = await hole(form.action, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ username: BENUTZER, password: passwort, credentialId: "" }),
  });

  if (res.status !== 302) {
    html = await res.text();
    form = formular(html);
    const otpFeld = form?.felder.find((f) => f === "otp" || f === "totp");
    if (!otpFeld) throw new Error(`Anmeldung abgelehnt: ${fehlertext(html) || "kein 2FA-Formular"} (HTTP ${res.status}).`);
    // Mehrere 2FA-Geräte: das passende wählen (Name aus OPTICA_GERAET, sonst das zuletzt eingerichtete).
    const geraete = [...html.matchAll(/toggleOTP\(\d+,\s*'([^']+)'\)[\s\S]*?pf-v5-c-tile__title">([^<]*)</g)].map((m) => ({ id: m[1], name: m[2].trim() }));
    const wunsch = process.env.OPTICA_GERAET ?? "UNICORN";
    const geraet = (wunsch && geraete.find((g) => g.name.toLowerCase() === wunsch.toLowerCase())) ?? geraete.at(-1);
    const body = new URLSearchParams({ [otpFeld]: totp(geheimnis, await frischesCodeFenster()), login: "Anmelden" });
    if (geraet) body.set("selectedCredentialId", geraet.id);
    res = await hole(form.action, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    if (res.status !== 302) {
      html = await res.text();
      throw new Error(`2FA abgelehnt: ${fehlertext(html) || "unbekannt"} (HTTP ${res.status}).`);
    }
  }

  const code = codeAus(res.headers.get("location") ?? "");
  if (!code) throw new Error("Kein Anmelde-Code in der Weiterleitung.");

  const tok = await fetch(`${AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: CLIENT_ID, code, redirect_uri: REDIRECT_URI, code_verifier: verifier }),
  });
  if (!tok.ok) throw new Error(`Token-Abruf fehlgeschlagen (HTTP ${tok.status}).`);
  const daten = await tok.json();
  refreshToken = daten.refresh_token;
  return daten.access_token;
}

// Die Anmeldung gilt bei OPTICA nur wenige Minuten: bei Bedarf mit dem Refresh-Token erneuern.
let refreshToken = null;
async function erneuern() {
  if (!refreshToken) return anmelden();
  const res = await fetch(`${AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: refreshToken }),
  });
  if (!res.ok) return anmelden();
  const daten = await res.json();
  refreshToken = daten.refresh_token ?? refreshToken;
  return daten.access_token;
}

export async function api(token, pfad, opts = {}) {
  const res = await fetch(API + pfad, { ...opts, headers: { ...(opts.headers ?? {}), Authorization: `bearer ${token}`, Accept: opts.accept ?? "application/json" } });
  if (res.status === 204) return null;
  if (!res.ok) throw Object.assign(new Error(`${pfad.split("?")[0]}: HTTP ${res.status}`), { status: res.status });
  return res;
}

async function main() {
  log(`Start (${NUR_LISTE ? "nur Liste" : "Abruf"}, ${JAHRE} Jahre)`);
  let token = await anmelden();
  log("Anmeldung ok");
  const hol = async (pfad, opts) => {
    try { return await api(token, pfad, opts); }
    catch (e) {
      if (e.status !== 401) throw e;
      token = await erneuern();
      log("Anmeldung erneuert");
      return api(token, pfad, opts);
    }
  };

  const filialen = (await (await hol("benutzer-service/v1/portal/authorization/filialen")).json()) ?? [];
  const kundenIds = filialen.map((f) => f.kundenId).filter(Boolean);
  if (!kundenIds.length) throw new Error("Keine Filiale/Kunden-ID für diesen Benutzer freigegeben.");

  const diesesJahr = new Date().getFullYear();
  let neu = 0, vorhanden = 0, leer = 0;
  for (let jahr = diesesJahr; jahr > diesesJahr - JAHRE; jahr--) {
    const res = await hol(`kundenabrechnung-service/v1/abrechnungen/abrechnungsarchiv?abrechnungsJahr=${jahr}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(kundenIds),
    });
    const liste = res ? await res.json() : [];
    log(`${jahr}: ${liste.length} Abrechnungen`);
    for (const a of liste) {
      const [id, art = ""] = (a.abrechnungsIdMitArt ?? "").split("/").map((s) => s.trim());
      if (!id) continue;
      const ordner = join(ZIEL, String(jahr));
      const datei = join(ordner, `OPTICA_${a.abrechnungsMonat}_${id}${art ? "_" + art : ""}.zip`);
      if (existsSync(datei)) { vorhanden++; continue; }
      if (NUR_LISTE) { log(`  neu: ${a.abrechnungsMonat} ${id}/${art}`); neu++; continue; }
      const zip = await hol(`kundenabrechnung-service/v1/abrechnungen/abrechnungsarchiv/details/zipexport/${id}`, { accept: "application/octet-stream, application/zip, */*" });
      if (!zip) { leer++; continue; }
      const daten = Buffer.from(await zip.arrayBuffer());
      mkdirSync(ordner, { recursive: true, mode: 0o700 });
      writeFileSync(datei + ".teil", daten, { mode: 0o600 });
      renameSync(datei + ".teil", datei);
      log(`  geladen: ${datei.replace(homedir(), "~")} (${Math.round(daten.length / 1024)} KB)`);
      neu++;
    }
  }
  log(`Fertig: ${neu} neu, ${vorhanden} schon vorhanden, ${leer} ohne Dokumente`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { log(`FEHLER: ${e.message}`); process.exit(1); });
}
