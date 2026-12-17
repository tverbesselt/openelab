import { describe, expect, it } from "vitest";
import { fotosVan, leesBegrippen, leesRegels, schrijfBegrippen } from "@/lib/begrippen";
import { begrippenVan, inhoudMetBegrippen } from "@/lib/begrippenBewerken";
import { generateExercisesFromWordList } from "@/lib/didacticEngine";
import { herhaalbareIds, kaartVoorHerhaling } from "@/lib/herhaalkaarten";
import type { OefeningVan, QuizMedia } from "@/lib/types";

/*
 * Een foto bij een begrip. Met een foto heeft een begrip geen betekenis in tekst nodig:
 * zo maakt een leraar NT2 een lijst zonder vertaling.
 */

const appel: QuizMedia = { soort: "afbeelding", url: "data:image/png;base64,AAAA" };
const peer: QuizMedia = {
  soort: "afbeelding",
  url: "data:image/png;base64,BBBB",
  bron: { licentie: "CC0", maker: "Een fotograaf" },
};

describe("een lijst met foto's inlezen", () => {
  it("laat een regel zonder betekenis vallen als er geen foto bij is", () => {
    const { begrippen, overgeslagen } = leesBegrippen("de appel\nde peer;la poire");
    expect(begrippen).toEqual([{ word: "de peer", translation: "la poire" }]);
    expect(overgeslagen).toEqual(["de appel"]);
  });

  it("neemt een woord met alleen een foto mee", () => {
    const { begrippen, overgeslagen } = leesBegrippen("de appel\nde peer;la poire\nde banaan", {
      "de appel": appel,
      "de peer": peer,
    });
    expect(begrippen).toEqual([
      { word: "de appel", translation: "", beeld: appel },
      { word: "de peer", translation: "la poire", beeld: peer },
    ]);
    expect(overgeslagen).toEqual(["de banaan"]);
  });

  it("toont elke regel, ook zonder betekenis", () => {
    expect(leesRegels("de appel\n\nde peer;la poire").map((r) => [r.word, r.translation])).toEqual([
      ["de appel", ""],
      ["de peer", "la poire"],
    ]);
  });

  it("schrijft een lijst terug zodat ze hetzelfde inleest", () => {
    const begrippen = [
      { word: "de appel", translation: "", beeld: appel },
      { word: "hallo, dag", translation: "", beeld: peer },
      { word: "de peer", translation: "la poire" },
    ];
    const tekst = schrijfBegrippen(begrippen);
    expect(tekst.split("\n")[0]).toBe("de appel");
    expect(leesBegrippen(tekst, fotosVan(begrippen)).begrippen).toEqual(begrippen);
  });
});

describe("werkvormen uit een lijst met foto's", () => {
  const lijst = [
    { word: "de appel", translation: "", beeld: appel },
    { word: "de peer", translation: "", beeld: peer },
    { word: "de banaan", translation: "la banane" },
    { word: "de kers", translation: "la cerise" },
  ];
  const { flashcardExercise, matchingExercise, quizExercise } = generateExercisesFromWordList("Fruit", lijst, {
    creatorName: "Sofie",
  });

  it("zet de foto op de kaart en op het paar", () => {
    if (flashcardExercise.type !== "flashcard" || matchingExercise.type !== "matching") throw new Error();
    expect(flashcardExercise.content.flashcards[0]).toMatchObject({ front: "de appel", back: "", beeld: appel });
    expect(flashcardExercise.content.flashcards[2].beeld).toBeUndefined();
    expect(matchingExercise.content.matchingPairs[1]).toMatchObject({ left: "de peer", right: "", beeld: peer });
  });

  it("vraagt in de quiz het woord bij de foto, zonder lege keuzes", () => {
    if (quizExercise.type !== "quiz") throw new Error();
    const vragen = quizExercise.content.questions;
    expect(vragen).toHaveLength(4);

    const metFoto = vragen[0];
    expect(metFoto.media?.url).toBe(appel.url);
    expect(metFoto.media?.alt).toBeTruthy();
    expect(metFoto.media?.alt).not.toContain("appel");
    expect(metFoto.options[metFoto.correctAnswers[0]]).toBe("de appel");

    const metTekst = vragen[2];
    expect(metTekst.media).toBeUndefined();
    expect(metTekst.options[metTekst.correctAnswers[0]]).toBe("la banane");

    for (const vraag of vragen) {
      expect(vraag.options.every((o) => o.trim())).toBe(true);
      expect(new Set(vraag.options).size).toBe(vraag.options.length);
    }
  });

  it("houdt de bron van een vrije afbeelding bij", () => {
    if (quizExercise.type !== "quiz") throw new Error();
    expect(quizExercise.content.questions[1].media?.bron).toEqual(peer.bron);
  });

  it("plant ook een kaart met alleen een foto in om te herhalen", () => {
    expect(herhaalbareIds(flashcardExercise)).toEqual(["fc-0", "fc-1", "fc-2", "fc-3"]);
    expect(herhaalbareIds(matchingExercise)).toHaveLength(4);
    expect(kaartVoorHerhaling(matchingExercise, "mp-0")).toMatchObject({ front: "de appel", back: "", beeld: appel });
  });

  it("zet de foto van een quizvraag op de voorkant van de herhaalkaart", () => {
    const kaart = kaartVoorHerhaling(quizExercise, "qz-0");
    expect(kaart?.beeldVoor?.url).toBe(appel.url);
    expect(kaart?.back).toBe("de appel");
  });
});

describe("een lijst met foto's aanpassen", () => {
  const kaarten: OefeningVan<"flashcard"> = {
    id: "fc",
    title: "Fruit",
    description: "",
    category: "language",
    didacticGoal: "automate",
    type: "flashcard",
    creatorName: "Sofie",
    visibility: "prive",
    shareCode: "ABC123",
    createdAt: "2026-12-16",
    tags: [],
    didacticConfig: { showImmediateFeedback: true, allowRetryMissed: true, enableGamification: false },
    content: {
      flashcards: [
        { id: "fc-0", front: "de appel", back: "", beeld: appel },
        { id: "fc-1", front: "de peer", back: "la poire" },
      ],
    },
  };

  it("start het formulier met de foto's die er al zijn", () => {
    expect(fotosVan(begrippenVan(kaarten) ?? [])).toEqual({ "de appel": appel });
  });

  it("volgt het formulier: een foto erbij, een foto weg", () => {
    const { flashcards } = inhoudMetBegrippen(kaarten, [
      { word: "de appel", translation: "pomme" },
      { word: "de peer", translation: "la poire", beeld: peer },
    ]) as OefeningVan<"flashcard">["content"];

    expect(flashcards[0]).toEqual({ id: "fc-0", front: "de appel", back: "pomme" });
    expect(flashcards[1]).toEqual({ id: "fc-1", front: "de peer", back: "la poire", beeld: peer });
  });
});
