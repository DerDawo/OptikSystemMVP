import { describe, expect, it } from "vitest";
import { formatIban, ibanGueltig } from "./iban";

describe("IBAN", () => {
  it("formatiert in Vierergruppen", () => {
    expect(formatIban("de89370400440532013000")).toBe(
      "DE89 3704 0044 0532 0130 00",
    );
    expect(formatIban("  ")).toBeNull();
  });
  it("prüft die Prüfziffer", () => {
    expect(ibanGueltig("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(ibanGueltig("DE89 3704 0044 0532 0130 01")).toBe(false);
  });
});
