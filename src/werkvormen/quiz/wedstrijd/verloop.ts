import type {
  WedstrijdAntwoord,
  WedstrijdInstellingen,
  WedstrijdSpeler,
  WedstrijdToestand,
} from "@/lib/types";
import {
  antwoordJuist,
  juisteTekstVan,
  puntenFactor,
  puntenVoor,
  rangschik,
  reeksBonus,
  teamStand,
  telGegeven,
  tijdVoor,
  type WedstrijdVraag,
} from "@/werkvormen/quiz/wedstrijd/spelregels";

/*
 * Het verloop van een quizwedstrijd, los van het scherm. Het bord van de leraar is de
 * scheidsrechter: het opent en sluit elke vraag en rekent de punten uit. Wat het daarbij
 * beslist, staat hier als gewone functies: wat de toestellen van een vraag te zien krijgen,
 * wat een vraag elke speler oplevert, en wat er na een vraag volgt.
 */

/** De vraag zoals de toestellen ze krijgen: met de opties, zonder het juiste antwoord. */
export function vraagVoorToestellen(
  vraag: WedstrijdVraag,
  instellingen: WedstrijdInstellingen
): NonNullable<WedstrijdToestand["vraag"]> {
  const { bron } = vraag;
  const factor = puntenFactor(bron);
  return {
    tekst: bron.question,
    opties: vraag.opties,
    meerdere: bron.type === "multiple_response",
    seconden: tijdVoor(bron, instellingen),
    ...(bron.type === "typ" ? { typen: true } : {}),
    ...(bron.type === "volgorde" ? { volgorde: true } : {}),
    ...(bron.type === "dia" ? { dia: true, diaTekst: bron.explanation ?? "" } : {}),
    ...(bron.media ? { media: bron.media } : {}),
    ...(vraag.optieMedia ? { optieMedia: vraag.optieMedia } : {}),
    ...(factor !== 1 && bron.type !== "dia" ? { punten: factor } : {}),
  };
}

export interface Afsluiting {
  /** Alle spelers met hun nieuwe punten, reeks en plaats, en de stand van hun team. */
  spelers: WedstrijdSpeler[];
  /** Hoeveel toestellen er antwoordden. */
  aantalAntwoorden: number;
  /** Hoeveel daarvan fout zaten. */
  aantalFout: number;
  /** De toestellen die antwoordden en fout zaten. */
  foutBij: string[];
  /** Wat de toestellen na de vraag te zien krijgen: het juiste antwoord en de verdeling. */
  uitleg: Pick<WedstrijdToestand, "juist" | "uitleg" | "verdeling" | "juisteTekst" | "gegeven">;
}

/**
 * Sluit een vraag af: wie juist zat, hoeveel punten dat oplevert, en hoe de klas verdeeld
 * was. `reactieMs` zegt hoe lang een toestel erover deed; het bord meet dat zelf, zodat er
 * niet te sjoemelen valt met de klok van een toestel.
 */
export function sluitVraagAf({
  vraag,
  vraagNr,
  instellingen,
  limietMs,
  spelers,
  antwoorden,
  reactieMs,
}: {
  vraag: WedstrijdVraag;
  vraagNr: number;
  instellingen: WedstrijdInstellingen;
  limietMs: number;
  spelers: WedstrijdSpeler[];
  antwoorden: WedstrijdAntwoord[];
  reactieMs: (apparaat: string) => number;
}): Afsluiting {
  const factor = puntenFactor(vraag.bron);
  const perToestel = new Map(antwoorden.map((a) => [a.apparaat, a]));

  const bijgewerkt = spelers.map((speler) => {
    const antwoord = perToestel.get(speler.apparaat);
    const juist = antwoordJuist(antwoord, vraag);
    // Een vraag zonder punten telt niet mee, ook niet voor de reeks.
    const punten = puntenVoor(juist, instellingen, reactieMs(speler.apparaat), limietMs) * factor;
    const reeks = factor === 0 ? (speler.reeks ?? 0) : juist ? (speler.reeks ?? 0) + 1 : 0;
    const bonus = juist && factor > 0 ? reeksBonus(reeks, instellingen) : 0;
    return {
      ...speler,
      punten: (speler.punten ?? 0) + punten + bonus,
      reeks,
      laatste: { vraagNr, beantwoord: Boolean(antwoord), juist, punten, bonus },
    };
  });

  // Eerst de plaats van elke speler, dan die van zijn team. Allebei komen in het document
  // van de speler, zodat elk toestel zijn stand ziet zonder de lijst te kennen.
  const gerangschikt = rangschik(bijgewerkt);
  const teams = instellingen.teams > 0 ? teamStand(gerangschikt, instellingen.teams) : [];
  const metTeam = gerangschikt.map((speler) => {
    const rij = teams.find((t) => t.sleutel === `team-${speler.team}`);
    return rij ? { ...speler, teamPunten: rij.punten, teamPlaats: rij.plaats } : speler;
  });

  const verdeling = vraag.opties.map(() => 0);
  const foutBij: string[] = [];
  // Bij een volgorde-vraag zegt een verdeling per optie niets: daar tellen we per optie
  // hoeveel toestellen ze op de juiste plaats zetten.
  const isVolgorde = vraag.bron.type === "volgorde";
  for (const antwoord of antwoorden) {
    if (isVolgorde) {
      (antwoord.keuze ?? []).forEach((keuze, plek) => {
        if (keuze >= 0 && keuze < verdeling.length && vraag.juist[plek] === keuze) verdeling[keuze]++;
      });
    } else {
      for (const keuze of antwoord.keuze ?? []) if (keuze >= 0 && keuze < verdeling.length) verdeling[keuze]++;
    }
    if (!antwoordJuist(antwoord, vraag)) foutBij.push(antwoord.apparaat);
  }

  // Bij een typvraag toont het bord wat de klas intypte in plaats van een verdeling.
  const isTyp = vraag.bron.type === "typ";
  return {
    spelers: metTeam,
    aantalAntwoorden: antwoorden.length,
    aantalFout: foutBij.length,
    foutBij,
    uitleg: {
      juist: vraag.juist,
      uitleg: vraag.bron.explanation,
      verdeling,
      ...(isTyp ? { juisteTekst: juisteTekstVan(vraag), gegeven: telGegeven(antwoorden, vraag) } : {}),
    },
  };
}

/** Wat er na de huidige stap komt. */
export type Stap = "volgendeVraag" | "tussenstand" | "podium";

export function volgendeStap(
  quiz: Pick<WedstrijdToestand, "fase" | "instellingen">,
  { isDia, isLaatste }: { isDia: boolean; isLaatste: boolean }
): Stap {
  // Na een dia volgt meteen de volgende vraag: er valt niets uit te leggen of te tellen.
  if (quiz.fase === "vraag" && isDia) return isLaatste ? "podium" : "volgendeVraag";
  if (quiz.fase === "uitleg" && quiz.instellingen.tussenstand === "elkeVraag" && !isLaatste) return "tussenstand";
  return isLaatste ? "podium" : "volgendeVraag";
}
