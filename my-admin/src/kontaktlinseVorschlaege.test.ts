import { describe, expect, it } from "vitest";
import {
  ACHSE_VORSCHLAEGE,
  BC_VORSCHLAEGE,
  SPH_VORSCHLAEGE,
  ZUSATZLEISTUNG_PREISE,
} from "./kontaktlinseVorschlaege";

describe("Kontaktlinsen-Vorauswahl", () => {
  it("Sph mit Vorzeichen und Komma", () => {
    expect(SPH_VORSCHLAEGE[0]).toBe("+8,00");
    expect(SPH_VORSCHLAEGE).toContain("-3,25");
    expect(SPH_VORSCHLAEGE.at(-1)).toBe("-12,00");
  });
  it("Achse 0–180, BC 7,8–9,2", () => {
    expect(ACHSE_VORSCHLAEGE).toContain("180");
    expect(BC_VORSCHLAEGE).toContain("8,6");
  });
  it("feste Preise", () => {
    expect(ZUSATZLEISTUNG_PREISE.Anpasslinsen).toBe(17.9);
    expect(ZUSATZLEISTUNG_PREISE.Anpassung).toBe(39.5);
  });
});
