import { describe, expect, it } from "vitest";
import { STANDAARD_INSTELLINGEN, type WedstrijdVraag } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { sluitVraagAf, volgendeStap, vraagVoorToestellen } from "@/werkvormen/quiz/wedstrijd/verloop";
import type {
  QuizQuestion,
  WedstrijdAntwoord,
  WedstrijdInstellingen,
  WedstrijdSpeler,
} from "../../src/lib/types";

/*
 * Het verloop van een quizwedstrijd: wat de toestellen van een vraag krijgen, wat een vraag
 * elke speler oplevert en wat er daarna volgt. Het bord van de leraar voert dit uit; hier
 * staat vast wat het beslist.
 */

const RUSTIG: WedstrijdInstellingen = { ...STANDAARD_INSTELLINGEN, reeksbonus: false };
const KLASSIEK: WedstrijdInstellingen = { ...RUSTIG, spelvorm: "klassiek" };

function vraag(bron: Partial<QuizQuestion> = {}, juist: number[] = [0]): WedstrijdVraag {
  const volledig: QuizQuestion = {
    id: "v1",
    question: "Hoofdstad van Frankrijk?",
    options: ["Parijs", "Lyon", "Nice"],
    correctAnswers: juist,
    type: "multiple_choice",
    explanation: "Parijs is de hoofdstad.",
    ...bron,
  };
  return { bron: volledig, opties: volledig.options, juist };
}

const speler = (apparaat: string, extra: Partial<WedstrijdSpeler> = {}): WedstrijdSpeler => ({
  apparaat,
  bijnaam: `Speler ${apparaat}`,
  op: "2026-11-22T10:00:00.000Z",
  ...extra,
});

const kiest = (apparaat: string, ...keuze: number[]): WedstrijdAntwoord => ({
  apparaat,
  vraagNr: 0,
  keuze,
  op: "2026-11-22T10:00:05.000Z",
});

function sluit(
  v: WedstrijdVraag,
  spelers: WedstrijdSpeler[],
  antwoorden: WedstrijdAntwoord[],
  instellingen = RUSTIG,
  reactie: Record<string, number> = {}
) {
  return sluitVraagAf({
    vraag: v,
    vraagNr: 0,
    instellingen,
    limietMs: 30000,
    spelers,
    antwoorden,
    reactieMs: (apparaat) => reactie[apparaat] ?? 0,
  });
}

const van = (spelers: WedstrijdSpeler[], apparaat: string) => spelers.find((s) => s.apparaat === apparaat)!;

describe("de vraag voor de toestellen", () => {
  it("bevat de opties en de tijd, maar niet het juiste antwoord of de uitleg", () => {
    const publiek = vraagVoorToestellen(vraag(), RUSTIG);
    expect(publiek).toEqual({
      tekst: "Hoofdstad van Frankrijk?",
      opties: ["Parijs", "Lyon", "Nice"],
      meerdere: false,
      seconden: 30,
    });
    expect(JSON.stringify(publiek)).not.toContain("Parijs is de hoofdstad");
  });

  it("zegt wat voor vraag het is: typen, ordenen, een dia, dubbele punten", () => {
    expect(vraagVoorToestellen(vraag({ type: "typ", options: [], antwoorden: ["Parijs"] }), RUSTIG).typen).toBe(true);
    expect(vraagVoorToestellen(vraag({ type: "volgorde" }), RUSTIG).volgorde).toBe(true);
    expect(vraagVoorToestellen(vraag({ type: "multiple_response" }), RUSTIG).meerdere).toBe(true);
    expect(vraagVoorToestellen(vraag({ punten: 2 }), RUSTIG).punten).toBe(2);

    const dia = vraagVoorToestellen(vraag({ type: "dia", explanation: "Even uitleg." }), RUSTIG);
    expect(dia).toMatchObject({ dia: true, diaTekst: "Even uitleg.", seconden: 0 });
  });

  it("neemt de tijd van de vraag zelf als de leraar daarvoor koos", () => {
    const eigenTijd = vraag({ seconden: 10 });
    expect(vraagVoorToestellen(eigenTijd, RUSTIG).seconden).toBe(30);
    expect(vraagVoorToestellen(eigenTijd, { ...RUSTIG, tijdUitQuiz: true }).seconden).toBe(10);
  });
});

describe("een vraag afsluiten", () => {
  it("rustig: 1000 punten voor wie juist zat, niets voor wie fout zat of niet antwoordde", () => {
    const uit = sluit(vraag(), [speler("a"), speler("b"), speler("c")], [kiest("a", 0), kiest("b", 1)]);

    expect(van(uit.spelers, "a")).toMatchObject({ punten: 1000, reeks: 1, plaats: 1 });
    expect(van(uit.spelers, "a").laatste).toEqual({ vraagNr: 0, beantwoord: true, juist: true, punten: 1000, bonus: 0 });
    expect(van(uit.spelers, "b")).toMatchObject({ punten: 0, reeks: 0, plaats: 2 });
    expect(van(uit.spelers, "c").laatste).toMatchObject({ beantwoord: false, juist: false, punten: 0 });

    expect(uit.aantalAntwoorden).toBe(2);
    expect(uit.aantalFout).toBe(1);
    expect(uit.foutBij).toEqual(["b"]);
    expect(uit.uitleg).toEqual({ juist: [0], uitleg: "Parijs is de hoofdstad.", verdeling: [1, 1, 0] });
  });

  it("klassiek: wie sneller antwoordt, krijgt meer, tussen 500 en 1000", () => {
    const uit = sluit(vraag(), [speler("snel"), speler("traag")], [kiest("snel", 0), kiest("traag", 0)], KLASSIEK, {
      snel: 0,
      traag: 30000,
    });
    expect(van(uit.spelers, "snel").punten).toBe(1000);
    expect(van(uit.spelers, "traag").punten).toBe(500);
  });

  it("telt de punten bij wat een speler al had, en houdt de reeks bij met bonus", () => {
    const metBonus = { ...RUSTIG, reeksbonus: true };
    const uit = sluit(
      vraag(),
      [speler("a", { punten: 2000, reeks: 2 }), speler("b", { punten: 500, reeks: 3 })],
      [kiest("a", 0), kiest("b", 2)],
      metBonus
    );
    // Het derde juiste antwoord op rij: 1000 plus 200 bonus.
    expect(van(uit.spelers, "a")).toMatchObject({ punten: 3200, reeks: 3 });
    expect(van(uit.spelers, "a").laatste).toMatchObject({ punten: 1000, bonus: 200 });
    // Een fout breekt de reeks.
    expect(van(uit.spelers, "b")).toMatchObject({ punten: 500, reeks: 0 });
  });

  it("een vraag zonder punten telt niet mee, ook niet voor de reeks; dubbel telt dubbel", () => {
    const zonder = sluit(vraag({ punten: 0 }), [speler("a", { reeks: 2 })], [kiest("a", 0)]);
    expect(van(zonder.spelers, "a")).toMatchObject({ punten: 0, reeks: 2 });

    const dubbel = sluit(vraag({ punten: 2 }), [speler("a")], [kiest("a", 0)]);
    expect(van(dubbel.spelers, "a").punten).toBe(2000);
  });

  it("gelijke punten delen dezelfde plaats", () => {
    const uit = sluit(vraag(), [speler("a"), speler("b"), speler("c")], [kiest("a", 0), kiest("b", 0)]);
    expect(uit.spelers.map((s) => [s.apparaat, s.plaats])).toEqual([
      ["a", 1],
      ["b", 1],
      ["c", 3],
    ]);
  });

  it("met teams krijgt elke speler de stand van zijn team: het gemiddelde van de leden", () => {
    const uit = sluit(
      vraag(),
      [speler("a", { team: 0 }), speler("b", { team: 0 }), speler("c", { team: 1 })],
      [kiest("a", 0), kiest("b", 1), kiest("c", 0)],
      { ...RUSTIG, teams: 2 }
    );
    expect(van(uit.spelers, "a")).toMatchObject({ teamPunten: 500, teamPlaats: 2 });
    expect(van(uit.spelers, "c")).toMatchObject({ teamPunten: 1000, teamPlaats: 1 });
  });

  it("meer dan één antwoord aanduiden: alleen alles juist telt", () => {
    const meerdere = vraag({ type: "multiple_response", correctAnswers: [0, 2] }, [0, 2]);
    const uit = sluit(meerdere, [speler("a"), speler("b")], [kiest("a", 0, 2), kiest("b", 0)]);
    expect(van(uit.spelers, "a").laatste?.juist).toBe(true);
    expect(van(uit.spelers, "b").laatste?.juist).toBe(false);
    expect(uit.uitleg.verdeling).toEqual([2, 0, 1]);
  });

  it("ordenen: de volgorde telt, en de verdeling zegt per deel hoe vaak het juist stond", () => {
    const ordenen = vraag({ type: "volgorde", options: ["een", "twee", "drie"], correctAnswers: [] }, [0, 1, 2]);
    const uit = sluit(ordenen, [speler("a"), speler("b")], [kiest("a", 0, 1, 2), kiest("b", 0, 2, 1)]);
    expect(van(uit.spelers, "a").laatste?.juist).toBe(true);
    expect(van(uit.spelers, "b").laatste?.juist).toBe(false);
    expect(uit.uitleg.verdeling).toEqual([2, 1, 1]);
  });

  it("typen: het bord krijgt het juiste antwoord en wat de klas intypte, samengelegd", () => {
    const typen = vraag({ type: "typ", options: [], antwoorden: ["Parijs", "Paris"] }, []);
    const typt = (apparaat: string, tekst: string): WedstrijdAntwoord => ({ apparaat, vraagNr: 0, tekst, op: "nu" });
    const uit = sluit(typen, [speler("a"), speler("b"), speler("c")], [typt("a", "parijs"), typt("b", "Parijs "), typt("c", "Lyon")]);

    expect(van(uit.spelers, "a").laatste?.juist).toBe(true);
    expect(van(uit.spelers, "c").laatste?.juist).toBe(false);
    expect(uit.uitleg.juisteTekst).toBe("Parijs");
    expect(uit.uitleg.gegeven).toEqual([
      { tekst: "parijs", aantal: 2, juist: true },
      { tekst: "Lyon", aantal: 1, juist: false },
    ]);
  });

  it("zonder spelers en zonder antwoorden blijft alles leeg", () => {
    const uit = sluit(vraag(), [], []);
    expect(uit.spelers).toEqual([]);
    expect(uit.foutBij).toEqual([]);
    expect(uit.uitleg.verdeling).toEqual([0, 0, 0]);
  });
});

describe("wat er na een stap volgt", () => {
  const metTussenstand = { ...RUSTIG, tussenstand: "elkeVraag" as const };
  const zonderTussenstand = { ...RUSTIG, tussenstand: "einde" as const };
  const midden = { isDia: false, isLaatste: false };
  const laatste = { isDia: false, isLaatste: true };

  it("na de uitleg komt de tussenstand, als de leraar die na elke vraag wil", () => {
    expect(volgendeStap({ fase: "uitleg", instellingen: metTussenstand }, midden)).toBe("tussenstand");
    expect(volgendeStap({ fase: "uitleg", instellingen: zonderTussenstand }, midden)).toBe("volgendeVraag");
    expect(volgendeStap({ fase: "tussenstand", instellingen: metTussenstand }, midden)).toBe("volgendeVraag");
  });

  it("na de laatste vraag komt het podium, zonder tussenstand ervoor", () => {
    expect(volgendeStap({ fase: "uitleg", instellingen: metTussenstand }, laatste)).toBe("podium");
    expect(volgendeStap({ fase: "tussenstand", instellingen: metTussenstand }, laatste)).toBe("podium");
  });

  it("na een dia volgt meteen de volgende vraag, of het podium als het de laatste was", () => {
    expect(volgendeStap({ fase: "vraag", instellingen: metTussenstand }, { isDia: true, isLaatste: false })).toBe("volgendeVraag");
    expect(volgendeStap({ fase: "vraag", instellingen: metTussenstand }, { isDia: true, isLaatste: true })).toBe("podium");
  });
});
