import { describe, expect, it } from "vitest";
import { talenVoorHerhaling } from "../../src/lib/herhaalkaarten";
import type { DidacticConfig, Exercise } from "../../src/lib/types";

const BASIS: DidacticConfig = {
  showImmediateFeedback: true,
  allowRetryMissed: true,
  enableGamification: false,
};

function oefening(type: string, config: Partial<DidacticConfig> = {}): Exercise {
  return { id: "x", type, didacticConfig: { ...BASIS, ...config } } as unknown as Exercise;
}

describe("taal van een herhaalkaart", () => {
  it("een begrippenlijst zonder keuze: begrip in de taal van de oefening, betekenis Nederlands", () => {
    expect(talenVoorHerhaling(oefening("flashcard", { spraakTaal: "fr-FR" }))).toEqual({
      voorkant: "fr-FR",
      achterkant: "nl-BE",
    });
  });

  it("een begrippenlijst Engels-Engels klinkt aan beide kanten Engels", () => {
    for (const type of ["flashcard", "wordtrainer", "matching"]) {
      expect(
        talenVoorHerhaling(oefening(type, { spraakTaal: "en-GB", betekenisTaal: "en-GB" }))
      ).toEqual({ voorkant: "en-GB", achterkant: "en-GB" });
    }
  });

  it("een quiz: vraag en antwoord in de taal van de oefening", () => {
    expect(talenVoorHerhaling(oefening("quiz", { spraakTaal: "es-ES" }))).toEqual({
      voorkant: "es-ES",
      achterkant: "es-ES",
    });
  });

  it("zonder taal: alles Nederlands, zoals vroeger", () => {
    expect(talenVoorHerhaling(oefening("flashcard"))).toEqual({
      voorkant: "nl-BE",
      achterkant: "nl-BE",
    });
  });
});
