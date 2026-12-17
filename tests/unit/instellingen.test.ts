/*
 * Schakelaars in Beheer: aan, uit, of uit maar open voor testers.
 */
import { describe, expect, it } from "vitest";
import { functieAan, normaliseer, STANDAARD_INSTELLINGEN, type Instellingen } from "@/lib/instellingen/types";

const basis = STANDAARD_INSTELLINGEN;

describe("normaliseer", () => {
  it("een document van vroeger, zonder lijst voor testers, blijft geldig", () => {
    expect(normaliseer({ uit: ["schrijven"] })).toEqual({ ...basis, uit: ["schrijven"], test: [] });
  });

  it("open voor testers kan alleen wat uit staat, en alleen bestaande functies", () => {
    expect(normaliseer({ uit: ["schrijven"], test: ["schrijven", "quiz", "bestaatniet"] }).test).toEqual([
      "schrijven",
    ]);
  });
});

describe("functieAan", () => {
  const i: Instellingen = { ...basis, uit: ["schrijven", "escaperoom", "wedstrijd"], test: ["schrijven", "wedstrijd"] };

  it("wie geen tester is, ziet niet wat uit staat", () => {
    expect(functieAan("schrijven", i)).toBe(false);
    expect(functieAan("escaperoom", i)).toBe(false);
    expect(functieAan("quiz", i)).toBe(true);
  });

  it("een tester ziet wat open is voor testers, en niets meer", () => {
    expect(functieAan("schrijven", i, true)).toBe(true);
    expect(functieAan("wedstrijd", i, true)).toBe(true);
    expect(functieAan("escaperoom", i, true)).toBe(false);
  });

  it("wat van een andere functie afhangt, volgt die ook voor een tester", () => {
    const zonderQuiz: Instellingen = { ...basis, uit: ["quiz", "wedstrijd"], test: ["wedstrijd"] };
    expect(functieAan("wedstrijd", zonderQuiz, true)).toBe(false);
    expect(functieAan("wedstrijd", { ...zonderQuiz, test: ["quiz", "wedstrijd"] }, true)).toBe(true);
  });
});
