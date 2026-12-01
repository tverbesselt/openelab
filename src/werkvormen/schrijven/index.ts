import dynamic from "next/dynamic";
import { NotebookPen } from "lucide-react";
import type { SpelerProps, AfdrukProps, LeraarProps, Werkvorm } from "../soorten";

export const schrijven: Werkvorm<"schrijven"> = {
  id: "schrijven",
  label: "Schrijfopdracht",
  uitleg:
    "De cursist schrijft een tekst in de browser. Jij ziet daarna hoe die tekst gegroeid is: wat getypt is, wat geplakt is en waar er gepauzeerd werd.",
  icon: NotebookPen,
  waar: "cursist",
  eenheid: ["opdracht", "opdrachten"],
  lesfase: "check",
  // Een tekst schrijven vraagt een goed stuk van de les.
  secondenPerItem: 1200,
  aantal: () => 1,
  tip:
    "Schrijf eerst je eigen ideeën op, ook als de zinnen nog niet mooi zijn. Verbeteren doe je daarna: wie eerst zelf formuleert, onthoudt en begrijpt het beter.",
  voorbeelden: () => import("./voorbeelden").then((m) => m.voorbeelden),
  maken: {
    titel: "Schrijfopdracht",
    uitleg: "Een tekst schrijven; jij ziet achteraf hoe hij tot stand kwam",
    Vorm: dynamic(() => import("@/werkvormen/schrijven/Maken").then((m) => m.SchrijfVorm)),
  },
  Speler: dynamic<SpelerProps<"schrijven">>(() => import("./Speler")),
  Afdruk: dynamic<AfdrukProps<"schrijven">>(() => import("./Afdruk")),
  Leraar: dynamic<LeraarProps<"schrijven">>(() => import("./Werken")),
};
