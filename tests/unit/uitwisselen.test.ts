import { describe, expect, it } from "vitest";
import { alsBestand, alsNieuwMateriaal, leesBestand, MAX_OEFENINGEN } from "../../src/lib/uitwisselen";
import { kopieVan } from "../../src/lib/labels";
import { herhaalbareIds, kaartVoorHerhaling, planNaQuiz, planVoorMorgen } from "../../src/lib/herhaalkaarten";
import { overDagen, sleutel, vandaag } from "../../src/lib/herhalen";
import type { Exercise, Herhaling } from "../../src/lib/types";

const LERAAR = { id: "leraar-1", naam: "Sofie Peeters" };

function quiz(extra: Partial<Exercise> = {}): Exercise {
  return {
    id: "q",
    title: "Hoofdsteden",
    description: "Europa",
    category: "quiz",
    didacticGoal: "check",
    type: "quiz",
    creatorName: "Jan Janssens",
    creatorId: "leraar-2",
    visibility: "groep",
    groepId: "g1",
    shareCode: "ABC234",
    vak: "Aardrijkskunde",
    content: {
      questions: [
        { id: "v1", question: "Hoofdstad van Frankrijk?", options: ["Parijs", "Lyon"], correctAnswers: [0], type: "multiple_choice", explanation: "" },
        { id: "v2", question: "Hoofdstad van Spanje?", options: ["Sevilla", "Madrid"], correctAnswers: [1], type: "multiple_choice", explanation: "" },
        { id: "d1", question: "Even uitleg", options: [], correctAnswers: [], type: "dia", explanation: "Tekst" },
      ],
    },
    didacticConfig: { showImmediateFeedback: true, allowRetryMissed: true, enableGamification: false, tweedeKans: true },
    createdAt: "2026-11-21",
    tags: ["Europa"],
    ...extra,
  } as Exercise;
}

describe("bewaren als bestand en inlezen", () => {
  it("het bestand bevat de oefening, niet van wie ze is of wie ze ziet", () => {
    const tekst = alsBestand([quiz()], { title: "Les 1", description: "Start" });
    expect(tekst).not.toContain("leraar-2");
    expect(tekst).not.toContain("ABC234");
    expect(tekst).not.toContain("groepId");
    const { oefeningen, map, overgeslagen } = leesBestand(tekst);
    expect(overgeslagen).toEqual([]);
    expect(map).toEqual({ title: "Les 1", description: "Start" });
    expect(oefeningen).toHaveLength(1);
    expect(oefeningen[0]).toMatchObject({ title: "Hoofdsteden", type: "quiz", vak: "Aardrijkskunde", tags: ["Europa"] });
    expect(oefeningen[0].didacticConfig.tweedeKans).toBe(true);
  });

  it("wat ingelezen is, wordt nieuw privé materiaal van wie het inleest", () => {
    const { oefeningen } = leesBestand(alsBestand([quiz(), quiz({ title: "Tweede" })]));
    let teller = 0;
    const nieuw = alsNieuwMateriaal(oefeningen, LERAAR, () => `CODE${++teller}`);
    expect(nieuw.map((ex) => ex.shareCode)).toEqual(["CODE1", "CODE2"]);
    expect(new Set(nieuw.map((ex) => ex.id)).size).toBe(2);
    for (const ex of nieuw) {
      expect(ex).toMatchObject({ creatorId: "leraar-1", creatorName: "Sofie Peeters", visibility: "prive" });
      expect(ex).not.toHaveProperty("groepId");
    }
    expect(nieuw[0].type === "quiz" && nieuw[0].content.questions).toHaveLength(3);
  });

  it("weigert wat geen bestand van Open E-lab is", () => {
    expect(() => leesBestand("geen json")).toThrow(/niet lezen/);
    expect(() => leesBestand(JSON.stringify({ oefeningen: [] }))).toThrow(/geen bestand van Open E-lab/);
    expect(() => leesBestand(JSON.stringify({ formaat: "open-e-lab", versie: 99, oefeningen: [] }))).toThrow(/nieuwere versie/);
  });

  it("slaat over wat onbruikbaar is en zegt waarom", () => {
    const bestand = {
      formaat: "open-e-lab",
      versie: 1,
      oefeningen: [
        { type: "hologram", title: "Onbekend", content: {} },
        { type: "quiz", title: "", content: { questions: [] } },
        { type: "quiz", title: "Kapot", content: { questions: "geen lijst" } },
        { type: "flashcard", title: "Zonder kaarten", content: {} },
        "tekst",
      ],
    };
    const { oefeningen, overgeslagen } = leesBestand(JSON.stringify(bestand));
    // Een lege inhoud vullen we aan; de rest valt eruit.
    expect(oefeningen.map((ex) => ex.title)).toEqual(["Zonder kaarten"]);
    expect(oefeningen[0].content).toEqual({ flashcards: [] });
    expect(oefeningen[0]).toMatchObject({ didacticGoal: "automate", description: "", tags: [] });
    expect(overgeslagen).toHaveLength(4);
    expect(overgeslagen[0]).toMatch(/werkvorm/);
  });

  it("haalt adressen weg die niet naar een gewone pagina of een ingesloten beeld wijzen", () => {
    const bestand = {
      formaat: "open-e-lab",
      versie: 1,
      oefeningen: [
        {
          type: "quiz",
          title: "Met media",
          cover: { soort: "afbeelding", url: "javascript:alert(1)" },
          content: {
            questions: [
              { id: "v1", question: "?", options: ["a"], correctAnswers: [0], type: "multiple_choice", explanation: "",
                media: { soort: "afbeelding", url: "https://voorbeeld.be/foto.png", bron: { licentie: "CC0", pagina: "javascript:alert(2)" } } },
              { id: "v2", question: "?", options: ["a"], correctAnswers: [0], type: "multiple_choice", explanation: "",
                media: { soort: "afbeelding", url: "data:text/html;base64,PHNjcmlwdD4=" } },
              { id: "v3", question: "?", options: ["a"], correctAnswers: [0], type: "multiple_choice", explanation: "",
                media: { soort: "afbeelding", url: "data:image/png;base64,AAAA" } },
            ],
          },
        },
      ],
    };
    const [ex] = leesBestand(JSON.stringify(bestand)).oefeningen;
    expect(ex.cover).toBeUndefined();
    const vragen = (ex.content as { questions: { media?: { url?: string; bron?: { pagina?: string } } }[] }).questions;
    expect(vragen[0].media?.url).toBe("https://voorbeeld.be/foto.png");
    expect(vragen[0].media?.bron).toEqual({ licentie: "CC0" });
    expect(vragen[1].media).not.toHaveProperty("url");
    expect(vragen[2].media?.url).toBe("data:image/png;base64,AAAA");
  });

  it("leest hoogstens tweehonderd oefeningen uit één bestand", () => {
    const veel = Array.from({ length: MAX_OEFENINGEN + 5 }, (_, i) => ({ type: "flashcard", title: `Set ${i}`, content: {} }));
    const { oefeningen, overgeslagen } = leesBestand(JSON.stringify({ formaat: "open-e-lab", versie: 1, oefeningen: veel }));
    expect(oefeningen).toHaveLength(MAX_OEFENINGEN);
    expect(overgeslagen.at(-1)).toMatch(/eerste 200/);
  });
});

describe("een kopie van materiaal", () => {
  it("is van wie kopieert, privé, met een eigen code en zonder de vakgroep of de prullenbak van de bron", () => {
    const kopie = kopieVan(quiz({ verwijderdOp: "2026-11-20T10:00:00.000Z" }), LERAAR, "NIEUW1");
    expect(kopie).toMatchObject({
      title: "Hoofdsteden (kopie)",
      creatorId: "leraar-1",
      creatorName: "Sofie Peeters",
      visibility: "prive",
      shareCode: "NIEUW1",
    });
    expect(kopie.id).not.toBe("q");
    expect(kopie).not.toHaveProperty("groepId");
    expect(kopie).not.toHaveProperty("verwijderdOp");
    expect(kopieVan(quiz(), LERAAR, "NIEUW2", "Hoofdsteden").title).toBe("Hoofdsteden");
  });
});

describe("gespreid herhalen voor elke werkvorm", () => {
  it("een quiz levert haar vragen als kaarten, zonder de dia's", () => {
    expect(herhaalbareIds(quiz())).toEqual(["v1", "v2"]);
    expect(kaartVoorHerhaling(quiz(), "v2")).toMatchObject({ id: "v2", front: "Hoofdstad van Spanje?", back: "Madrid" });
    expect(kaartVoorHerhaling(quiz(), "weg")).toBeNull();
  });

  it("flashcards blijven werken zoals voorheen", () => {
    const kaarten = {
      ...quiz(),
      type: "flashcard",
      content: { flashcards: [{ id: "k1", front: "maison", back: "huis" }] },
    } as Exercise;
    expect(herhaalbareIds(kaarten)).toEqual(["k1"]);
    expect(kaartVoorHerhaling(kaarten, "k1")).toMatchObject({ front: "maison", back: "huis" });
  });

  it("na een quiz komt wat fout ging meteen terug, en schuift wat juist was een doos op", () => {
    const bestaand = new Map<string, Herhaling>([
      [sleutel("q", "v1"), { id: sleutel("q", "v1"), oefeningId: "q", kaartId: "v1", doos: 2, volgende: "2026-01-01", bijgewerkt: "" }],
    ]);
    const plan = planNaQuiz(quiz(), ["v2"], bestaand);
    expect(plan.map((h) => [h.kaartId, h.doos])).toEqual([["v1", 3], ["v2", 0]]);
    expect(plan[1].volgende).toBe(vandaag());
  });

  it("inplannen zet alleen wat nog niet gepland stond, met morgen als eerste beurt", () => {
    const bestaand = new Map<string, Herhaling>([
      [sleutel("q", "v1"), { id: sleutel("q", "v1"), oefeningId: "q", kaartId: "v1", doos: 4, volgende: "2026-12-31", bijgewerkt: "" }],
    ]);
    const plan = planVoorMorgen(quiz(), bestaand);
    expect(plan).toMatchObject([{ id: sleutel("q", "v2"), kaartId: "v2", doos: 0, volgende: overDagen(1) }]);
    const alles = new Map<string, Herhaling>([...bestaand, ...plan.map((h): [string, Herhaling] => [h.id, h])]);
    expect(planVoorMorgen(quiz(), alles)).toEqual([]);
  });
});
