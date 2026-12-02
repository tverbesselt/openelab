import type { Exercise, FlashcardItem, Herhaling } from "./types";
import { kaartUit, overDagen, plan, sleutel } from "./herhalen";
import { opfrisItemsVan } from "./opfrissen";

/*
 * Gespreid herhalen voor elke werkvorm met een vraag en een antwoord.
 *
 * Flashcards en woorden plant de speler zelf in, kaart per kaart. De andere werkvormen
 * (quiz, lezen, matching, invullen, werkwoorden, ...) hebben ook vragen met een antwoord:
 * dezelfde die Opfrissen op het bord zet. Die komen hier als kaart terug: de vraag vooraan,
 * het antwoord achteraan, en de cursist zegt zelf of hij het wist.
 */

/** De id's van alles wat uit deze oefening herhaald kan worden. */
export function herhaalbareIds(ex: Exercise): string[] {
  const voorvoegsel = `${ex.id}-`;
  return opfrisItemsVan(ex)
    .filter((item) => item.id.startsWith(voorvoegsel) && item.vraag.trim() && item.antwoord.trim())
    .map((item) => item.id.slice(voorvoegsel.length));
}

/** De kaart achter een herhaling, van welke werkvorm ook. Null als ze niet meer bestaat. */
export function kaartVoorHerhaling(ex: Exercise, kaartId: string): FlashcardItem | null {
  const kaart = kaartUit(ex, kaartId);
  if (kaart) return kaart;
  const item = opfrisItemsVan(ex).find((i) => i.id === `${ex.id}-${kaartId}`);
  if (!item || !item.vraag.trim() || !item.antwoord.trim()) return null;
  return { id: kaartId, front: item.vraag, back: item.antwoord, exampleSentence: item.toelichting };
}

/**
 * Na een quiz: elke vraag krijgt haar plaats in de planning. Wat fout ging, komt meteen
 * terug; wat juist was, schuift een doos op.
 */
export function planNaQuiz(
  ex: Exercise,
  foutVragen: string[],
  bestaand: Map<string, Herhaling>
): Herhaling[] {
  const fout = new Set(foutVragen);
  return herhaalbareIds(ex).map((kaartId) =>
    plan(ex.id, kaartId, fout.has(kaartId) ? "niet" : "wist", bestaand.get(sleutel(ex.id, kaartId)))
  );
}

/**
 * Zet alles uit een oefening in de planning, voor wie ze net maakte. Morgen is de eerste
 * beurt: vandaag zit het nog vers in het hoofd. Wat al gepland stond, blijft zoals het was.
 */
export function planVoorMorgen(ex: Exercise, bestaand: Map<string, Herhaling>): Herhaling[] {
  const nu = new Date().toISOString();
  return herhaalbareIds(ex)
    .filter((kaartId) => !bestaand.has(sleutel(ex.id, kaartId)))
    .map((kaartId) => ({
      id: sleutel(ex.id, kaartId),
      oefeningId: ex.id,
      kaartId,
      doos: 0,
      volgende: overDagen(1),
      bijgewerkt: nu,
    }));
}
