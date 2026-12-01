import type { OefeningVan } from "@/lib/types";

/** Voorbeeldmateriaal voor de demomodus. */
export const voorbeelden: OefeningVan<"schrijven">[] = [
  {
    id: "ex-schrijven-1",
    title: "Schrijfopdracht — Mijn mening over thuiswerk",
    description: "Schrijf een korte tekst. Je leraar ziet daarna hoe je tekst gegroeid is.",
    category: "practice",
    didacticGoal: "check",
    type: "schrijven",
    creatorName: "Open E-lab",
    visibility: "organisatie",
    shareCode: "SCHR01",
    tags: ["Schrijfopdracht", "Schrijven"],
    content: {
      schrijfopdracht: {
        opdracht:
          "Is thuiswerk een goed idee? Schrijf een korte tekst waarin je je mening geeft en uitlegt waarom je dat vindt.",
        richtlijnen:
          "Begin met je mening in één zin. Geef daarna twee argumenten, elk met een voorbeeld. Sluit af met een besluit.",
        minWoorden: 120,
      },
    },
    didacticConfig: {
      showImmediateFeedback: false,
      allowRetryMissed: false,
      enableGamification: false,
    },
    createdAt: "2026-12-01",
  },
];
