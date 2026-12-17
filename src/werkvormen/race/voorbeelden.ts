import type { OefeningVan } from "@/lib/types";

/** Voorbeeldmateriaal voor de demomodus. */
export const voorbeelden: OefeningVan<"race">[] = [
  {
    id: "ex-race-1",
    title: "Engels-Frans — In de stad en aan tafel",
    description: "Woorden leren in levels: eerst herkennen, dan zelf schrijven, in twee richtingen.",
    category: "language",
    didacticGoal: "automate",
    type: "race",
    creatorName: "Sofie Peeters",
    visibility: "organisatie",
    shareCode: "RACE01",
    tags: ["Engels", "Frans", "Woordenschat", "Woordrace"],
    content: {
      race: {
        perLevel: 8,
        spelling: "soepel",
        woorden: [
        { id: "rw-1", a: "house", b: "maison" },
        { id: "rw-2", a: "car", b: "voiture" },
        { id: "rw-3", a: "street", b: "rue" },
        { id: "rw-4", a: "bridge", b: "pont" },
        { id: "rw-5", a: "station", b: "gare" },
        { id: "rw-6", a: "shop", b: "magasin" },
        { id: "rw-7", a: "school", b: "école" },
        { id: "rw-8", a: "church", b: "église" },
        { id: "rw-9", a: "bread", b: "pain" },
        { id: "rw-10", a: "water", b: "eau" },
        { id: "rw-11", a: "cheese", b: "fromage" },
        { id: "rw-12", a: "apple", b: "pomme" },
        { id: "rw-13", a: "milk", b: "lait" },
        { id: "rw-14", a: "egg", b: "œuf" },
        { id: "rw-15", a: "fish", b: "poisson" },
        { id: "rw-16", a: "chicken", b: "poulet" },
        ],
      },
    },
    didacticConfig: {
      showImmediateFeedback: true,
      allowRetryMissed: true,
      enableGamification: false,
      spraakTaal: "en-GB",
      betekenisTaal: "fr-FR",
    },
    createdAt: "2026-12-12",
  },
];
