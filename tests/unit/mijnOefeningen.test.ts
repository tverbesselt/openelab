import { describe, expect, it } from "vitest";
import { wanneerInWoorden } from "@/lib/mijnOefeningen";
import { ALLE_FUNCTIES, isExtraFunctie } from "@/lib/instellingen/functies";
import { functieAan, STANDAARD_INSTELLINGEN } from "@/lib/instellingen/types";

describe("wanneer een cursist een oefening het laatst opende", () => {
  const nu = new Date(2026, 11, 13, 9, 0);

  it("zegt het in gewone woorden", () => {
    expect(wanneerInWoorden(new Date(2026, 11, 13, 8, 0).toISOString(), nu)).toBe("vandaag");
    // Gisteren laat op de avond is gisteren, ook al is het geen 24 uur geleden.
    expect(wanneerInWoorden(new Date(2026, 11, 12, 23, 30).toISOString(), nu)).toBe("gisteren");
    expect(wanneerInWoorden(new Date(2026, 11, 10, 12, 0).toISOString(), nu)).toBe("3 dagen geleden");
    expect(wanneerInWoorden(new Date(2026, 10, 2, 12, 0).toISOString(), nu)).toBe("op 2 november");
    expect(wanneerInWoorden(new Date(2025, 4, 20, 12, 0).toISOString(), nu)).toBe("op 20 mei 2025");
  });

  it("struikelt niet over een kapotte datum of een klok die voorloopt", () => {
    expect(wanneerInWoorden("geen datum", nu)).toBe("");
    expect(wanneerInWoorden(new Date(2026, 11, 14, 8, 0).toISOString(), nu)).toBe("vandaag");
  });
});

describe("de schakelaar Mijn oefeningen", () => {
  it("staat in Beheer en volgt de standen uit, aan en open voor testers", () => {
    expect(ALLE_FUNCTIES).toContain("mijnoefeningen");
    expect(isExtraFunctie("mijnoefeningen")).toBe(true);
    const uit = { ...STANDAARD_INSTELLINGEN, uit: ["mijnoefeningen" as const] };
    const test = { ...uit, test: ["mijnoefeningen" as const] };
    expect(functieAan("mijnoefeningen", STANDAARD_INSTELLINGEN)).toBe(true);
    expect(functieAan("mijnoefeningen", uit, true)).toBe(false);
    expect(functieAan("mijnoefeningen", test, false)).toBe(false);
    expect(functieAan("mijnoefeningen", test, true)).toBe(true);
  });
});
