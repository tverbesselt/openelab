import dynamic from "next/dynamic";
import { Flag } from "lucide-react";
import type { SpelerProps, AfdrukProps, Werkvorm } from "../soorten";

export const race: Werkvorm<"race"> = {
  id: "race",
  label: "Woordrace",
  uitleg:
    "Een lange woordenlijst in levels. Elk woord gaat van herkennen naar zelf schrijven, in twee richtingen. Elke cursist rijdt alleen, op eigen tempo.",
  icon: Flag,
  waar: "cursist",
  eenheid: ["woord", "woorden"],
  lesfase: "automate",
  // Drie treden per woord, en een fout komt terug.
  secondenPerItem: 25,
  aantal: (inhoud) => inhoud.race.woorden.length,
  tip:
    "Eerst herkennen, dan zelf schrijven. Een woord dat fout gaat, komt terug tot het lukt. Stop gerust tussendoor: je voortgang blijft bewaard.",
  opfris: (ex) =>
    ex.content.race.woorden.map((woord) => ({
      id: `${ex.id}-${woord.id}`,
      vraag: woord.a,
      antwoord: woord.b,
      bron: ex.title,
    })),
  voorbeelden: () => import("./voorbeelden").then((m) => m.voorbeelden),
  maken: {
    titel: "Woordrace",
    uitleg: "Een lange woordenlijst in levels, van herkennen tot schrijven",
    Vorm: dynamic(() => import("./Maken").then((m) => m.RaceVorm)),
  },
  Speler: dynamic<SpelerProps<"race">>(() => import("./Speler")),
  Afdruk: dynamic<AfdrukProps<"race">>(() => import("./Afdruk")),
};
