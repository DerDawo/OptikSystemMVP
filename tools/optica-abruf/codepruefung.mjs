// Zeigt den aktuellen 2FA-Code aus dem Schlüsselbund in drei Verfahren an,
// zum Vergleich mit der Authenticator-App. Der Schlüssel selbst wird nicht ausgegeben.
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
const s = execFileSync("security", ["find-generic-password", "-s", "unicorn-optica-totp", "-a", "uabruf-311600532", "-w"], { encoding: "utf8" })
  .toUpperCase().replace(/[^A-Z2-7]/g, "");
const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let b = 0, v = 0; const k = [];
for (const c of s) { v = (v << 5) | a.indexOf(c); b += 5; if (b >= 8) { k.push((v >>> (b - 8)) & 255); b -= 8; } }
const code = (alg, t) => { const z = Buffer.alloc(8); z.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = createHmac(alg, Buffer.from(k)).update(z).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"); };
const t = Date.now();
for (const alg of ["sha1", "sha256", "sha512"]) console.log(alg.toUpperCase().padEnd(7), "jetzt:", code(alg, t), "  davor:", code(alg, t - 30000), "  danach:", code(alg, t + 30000));
