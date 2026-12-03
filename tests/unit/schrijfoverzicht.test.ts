import { describe, expect, it } from "vitest";
import {
  MAX_TEKST_SAMENVATTING,
  berichtenVoorSamenvatting,
  feitenVan,
  klasRegel,
  klasoverzicht,
  metNamen,
  momentRegels,
  momenten,
  type KlasRij,
} from "@/lib/schrijfoverzicht";
import { PAUZE_MS, kengetallen, voegToe, type Stap } from "@/lib/schrijven";
import type { Beurt } from "@/lib/schrijfhulp";

/** Een cursist die typt, plakt en van de assistent overneemt, in tekens. */
function rij(getypt: number, geplakt: number, vanAssistent: number, gesprek: Beurt[] = [], ingediend = true): KlasRij {
  const log: Stap[] = [];
  let tijd = 0;
  let positie = 0;
  const erbij = (aantal: number, soort: "t" | "p" | "a") => {
    if (aantal === 0) return;
    // Typen komt teken per teken; de rest in één keer.
    if (soort === "t") {
      for (let i = 0; i < aantal; i++) voegToe(log, (tijd += 200), positie++, 0, "x", "t");
    } else {
      voegToe(log, (tijd += 5_000), positie, 0, "y".repeat(aantal), soort);
      positie += aantal;
    }
  };
  erbij(getypt, "t");
  erbij(geplakt, "p");
  erbij(vanAssistent, "a");
  return { k: kengetallen(log), gesprek, ingediend };
}

describe("de opvallende momenten", () => {
  it("zet plakken, pauzes, wissen en vragen aan de assistent op volgorde van tijd", () => {
    const log: Stap[] = [];
    voegToe(log, 0, 0, 0, "Begin. ", "t");
    voegToe(log, 10_000, 7, 0, "Een geplakt stuk van elders. ", "p");
    voegToe(log, 10_000 + PAUZE_MS + 5_000, 36, 0, "Van de assistent overgenomen zin.", "a");
    voegToe(log, 200_000, 0, 60, "", "t");
    const gesprek: Beurt[] = [
      [20_000, "c", "Is dit een goede inleiding?"],
      [24_000, "a", "Ja."],
    ];
    const lijst = momenten(log, gesprek);
    expect(lijst.map((m) => m.tekst)).toEqual([
      "29 tekens geplakt of in één keer ingevoegd",
      "Pauze van 1 min",
      "Vraag aan de assistent: Is dit een goede inleiding?",
      "33 tekens overgenomen van de assistent",
      "Pauze van 2 min",
      "60 tekens gewist",
    ]);
    // De vraag springt naar de tekst van dat moment: na de twee eerste stappen.
    expect(lijst[2].na).toBe(2);
    expect(momentRegels(lijst)[0]).toBe("0:10 29 tekens geplakt of in één keer ingevoegd");
  });

  it("kort een lange vraag in", () => {
    const [moment] = momenten([], [[0, "c", "woord ".repeat(40)]]);
    expect(moment.tekst.length).toBeLessThan(100);
    expect(moment.tekst.endsWith("…")).toBe(true);
  });
});

describe("het klasoverzicht", () => {
  it("telt de klas samen en neemt de middelste cursist voor woorden en tijd", () => {
    const vraag: Beurt[] = [
      [0, "c", "Hoe begin ik?"],
      [1, "a", "Met een aanspreking."],
    ];
    const klas = klasoverzicht([rij(100, 0, 0), rij(50, 50, 0, [], false), rij(40, 0, 60, [...vraag, ...vraag])]);
    expect(klas.aantal).toBe(3);
    expect(klas.ingediend).toBe(2);
    // 300 tekens samen: 190 getypt, 50 geplakt, 60 van de assistent.
    expect([klas.getypt, klas.geplakt, klas.vanAssistent]).toEqual([63, 17, 20]);
    expect(klas.vroegen).toBe(1);
    expect(klas.vragen).toBe(2);
    expect(klas.woorden).toBe(1);
  });

  it("geeft nullen voor een lege klas", () => {
    const klas = klasoverzicht([]);
    expect([klas.aantal, klas.woorden, klas.schrijftijdMs, klas.getypt, klas.vragen]).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("wat naar het taalmodel gaat voor een samenvatting", () => {
  it("beschrijft één cursist met cijfers, momenten, gesprek en tekst, zonder naam", () => {
    const r = rij(60, 40, 0, [
      [0, "c", "Is mijn slot goed?"],
      [1, "a", "Het slot is kort maar duidelijk."],
    ]);
    const feiten = feitenVan(r.k, r.gesprek, true);
    expect(feiten[0]).toContain("ingediend");
    expect(feiten.join("\n")).toContain("60% zelf getypt, 40% geplakt");
    expect(feiten.join("\n")).toContain("1 vraag aan de assistent");

    const berichten = berichtenVoorSamenvatting({
      soort: "cursist",
      opdracht: "Schrijf een mail.",
      tekst: "Beste verhuurder,",
      feiten,
      momenten: ["0:10 40 tekens geplakt of in één keer ingevoegd"],
      gesprek: [
        { wie: "c", tekst: "Is mijn slot goed?" },
        { wie: "a", tekst: "Het slot is kort maar duidelijk." },
      ],
    });
    expect(berichten.map((b) => b.role)).toEqual(["system", "user"]);
    expect(berichten[0].content).toContain("je oordeelt niet");
    expect(berichten[1].content).toContain("Schrijf een mail.");
    expect(berichten[1].content).toContain("- 0:10 40 tekens geplakt");
    expect(berichten[1].content).toContain("Cursist: Is mijn slot goed?");
    expect(berichten[1].content).toContain("<tekst>\nBeste verhuurder,\n</tekst>");
  });

  it("kapt een lange tekst af", () => {
    const [, vraag] = berichtenVoorSamenvatting({
      soort: "cursist",
      opdracht: "Schrijf.",
      tekst: "a".repeat(MAX_TEKST_SAMENVATTING + 5_000),
      feiten: [],
      momenten: [],
      gesprek: [],
    });
    expect(vraag.content).toContain("de rest is weggelaten");
    expect(vraag.content.length).toBeLessThan(MAX_TEKST_SAMENVATTING + 1_000);
    expect(vraag.content).toContain("Gesprek met de assistent:\n(geen)");
  });

  it("stuurt de klas met nummers in plaats van namen, en zet de namen daarna terug", () => {
    const regel = klasRegel(2, rij(50, 50, 0, [], false));
    expect(regel.startsWith("Cursist 2: ")).toBe(true);
    expect(regel).toContain("50% geplakt");
    expect(regel).toContain("niet ingediend");

    const [systeem, vraag] = berichtenVoorSamenvatting({
      soort: "klas",
      opdracht: "Schrijf een mail.",
      cursisten: [klasRegel(1, rij(100, 0, 0)), regel],
      vragen: ["Hoe begin ik?"],
    });
    expect(systeem.content).toContain("Cursist 3");
    expect(vraag.content).toContain("- Cursist 2: ");
    expect(vraag.content).toContain("- Hoe begin ik?");

    expect(metNamen("Cursist 2 plakte veel; Cursist 1 en Cursist 9 niet.", ["Amira", "Bram"])).toBe(
      "Bram plakte veel; Amira en Cursist 9 niet."
    );
  });
});
