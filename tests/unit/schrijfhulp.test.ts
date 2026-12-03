import { describe, expect, it } from "vitest";
import {
  AI_NIVEAUS,
  BEURTEN_MEE,
  MAX_GESPREK,
  MAX_INSTRUCTIE,
  MAX_TEKST_MEE,
  aantalVragen,
  berichtenVoorModel,
  bewaarGesprek,
  instructieVan,
  komtVanAssistent,
  leesGesprek,
  niveauVan,
  systeemprompt,
  type Beurt,
} from "@/lib/schrijfhulp";
import { kengetallen, leesLog, speelAf, voegToe, type Stap } from "@/lib/schrijven";
import type { Schrijfopdracht } from "@/lib/types";

const opdracht = (extra: Partial<Schrijfopdracht> = {}): Schrijfopdracht => ({
  opdracht: "Schrijf een mail aan je verhuurder.",
  richtlijnen: "Drie alinea's.",
  minWoorden: 120,
  ai: "feedback",
  ...extra,
});

describe("het niveau van de assistent", () => {
  it("is geen assistent als er niets of iets onbekends staat", () => {
    expect(niveauVan(null).id).toBe("geen");
    expect(niveauVan({}).id).toBe("geen");
    expect(niveauVan({ ai: "alles" as never }).id).toBe("geen");
    expect(niveauVan({ ai: "partner" }).id).toBe("partner");
  });

  it("heeft voor elk niveau met assistent een voorkeuze en uitleg voor de cursist", () => {
    for (const niveau of AI_NIVEAUS.filter((n) => n.id !== "geen")) {
      expect(niveau.instructie.length).toBeGreaterThan(50);
      expect(niveau.voorCursist.length).toBeGreaterThan(20);
    }
  });

  it("gebruikt de aanpassing van de leraar, en anders de voorkeuze", () => {
    expect(instructieVan(opdracht())).toBe(niveauVan({ ai: "feedback" }).instructie);
    expect(instructieVan(opdracht({ aiInstructie: "  " }))).toBe(niveauVan({ ai: "feedback" }).instructie);
    expect(instructieVan(opdracht({ aiInstructie: "Antwoord in het Frans." }))).toBe("Antwoord in het Frans.");
    expect(instructieVan(opdracht({ aiInstructie: "x".repeat(5000) }))).toHaveLength(MAX_INSTRUCTIE);
  });
});

describe("het gesprek", () => {
  const gesprek: Beurt[] = [
    [1_000, "c", "Is mijn inleiding duidelijk?"],
    [3_000, "a", "Je inleiding zegt meteen wat het probleem is. Dat is sterk."],
  ];

  it("leest terug wat bewaard werd, en laat vallen wat geen beurt is", () => {
    expect(leesGesprek(bewaarGesprek(gesprek))).toEqual(gesprek);
    expect(leesGesprek(undefined)).toEqual([]);
    expect(leesGesprek("geen json")).toEqual([]);
    expect(leesGesprek(JSON.stringify([[1, "x", "nee"], [2, "c"], "tekst", [3, "a", "ja"]]))).toEqual([[3, "a", "ja"]]);
  });

  it("telt alleen de vragen van de cursist", () => {
    expect(aantalVragen(gesprek)).toBe(1);
    expect(aantalVragen([])).toBe(0);
  });

  it("laat de oudste beurten vallen als het te groot wordt", () => {
    const lang: Beurt[] = [];
    for (let i = 0; i < 100; i++) lang.push([i, "c", `vraag ${i}`], [i, "a", "x".repeat(2_500)]);
    const json = bewaarGesprek(lang);
    expect(json.length).toBeLessThanOrEqual(MAX_GESPREK);
    const over = leesGesprek(json);
    expect(over[over.length - 1]).toEqual(lang[lang.length - 1]);
    expect(over[0][1]).toBe("c");
  });

  it("herkent wat uit een antwoord van de assistent komt", () => {
    expect(komtVanAssistent("Je inleiding zegt meteen wat het probleem is.", gesprek)).toBe(true);
    // Witruimte en hoofdletters doen er niet toe: kopiëren verandert die soms.
    expect(komtVanAssistent("  zegt meteen wat\nhet PROBLEEM is", gesprek)).toBe(true);
    // Een eigen vraag terugplakken is geen overname.
    expect(komtVanAssistent("Is mijn inleiding duidelijk?", gesprek)).toBe(false);
    // Een los woord zegt niets.
    expect(komtVanAssistent("sterk", gesprek)).toBe(false);
    expect(komtVanAssistent("Een zin van een heel andere plek.", gesprek)).toBe(false);
  });
});

describe("wat naar het taalmodel gaat", () => {
  it("zet de opdracht, de afspraken en de grens van de leraar in de vaste opdracht", () => {
    const prompt = systeemprompt(opdracht());
    expect(prompt).toContain("Schrijf een mail aan je verhuurder.");
    expect(prompt).toContain("Drie alinea's.");
    expect(prompt).toContain("120 woorden");
    expect(prompt).toContain(niveauVan({ ai: "feedback" }).instructie);
    expect(systeemprompt(opdracht({ richtlijnen: "", minWoorden: 0 }))).not.toContain("Afspraken van de leraar");
  });

  it("geeft de tekst alleen mee met de nieuwe vraag, tussen merktekens", () => {
    const berichten = berichtenVoorModel(
      opdracht(),
      "Beste verhuurder,",
      [
        { wie: "c", tekst: "Hoe begin ik?" },
        { wie: "a", tekst: "Met een aanspreking." },
      ],
      "Is dit goed?"
    );
    expect(berichten.map((b) => b.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(berichten[1].content).toBe("Hoe begin ik?");
    expect(berichten[3].content).toBe("<tekst>\nBeste verhuurder,\n</tekst>\n\nVraag van de cursist: Is dit goed?");
  });

  it("zegt het als er nog niets geschreven is", () => {
    const berichten = berichtenVoorModel(opdracht(), "  ", [], "Help");
    expect(berichten[1].content).toContain("(nog niets geschreven)");
  });

  it("houdt een lang gesprek en een lange tekst binnen de perken", () => {
    const eerder = Array.from({ length: 40 }, (_, i) => ({ wie: i % 2 ? ("a" as const) : ("c" as const), tekst: `beurt ${i}` }));
    const berichten = berichtenVoorModel(opdracht(), "a".repeat(MAX_TEKST_MEE + 500) + "EINDE", eerder, "v".repeat(5_000));
    expect(berichten).toHaveLength(BEURTEN_MEE + 2);
    expect(berichten[1].content).toBe(`beurt ${40 - BEURTEN_MEE}`);
    const laatste = berichten[berichten.length - 1].content;
    expect(laatste).toContain("het begin is weggelaten");
    expect(laatste).toContain("EINDE");
    expect(laatste.length).toBeLessThan(MAX_TEKST_MEE + 1_000);
  });
});

describe("overname van de assistent in het logboek", () => {
  it("krijgt een eigen herkomst en telt niet als geplakt", () => {
    const log: Stap[] = [];
    voegToe(log, 0, 0, 0, "Zelf. ", "t");
    voegToe(log, 5_000, 6, 0, "Een zin die de assistent voorstelde, langer dan dertig tekens.", "a");
    voegToe(log, 9_000, 6, 0, "Van elders geplakt. ", "p");
    expect(leesLog(JSON.stringify(log))).toHaveLength(3);
    expect(speelAf(log).map((s) => s.soort)).toEqual(["t", "p", "a"]);
    const k = kengetallen(log);
    expect(k.vanAssistent).toBe(62);
    expect(k.overnames).toBe(1);
    expect(k.geplakt).toBe(20);
    expect(k.plakmomenten).toBe(1);
    expect(k.getypt).toBe(6);
  });
});
