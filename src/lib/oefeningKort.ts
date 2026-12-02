import type { Exercise, OefeningKort } from "@/lib/types";
import { aantalItems } from "@/werkvormen/register";
import { vulInhoudAan } from "@/lib/oefeningInhoud";

/**
 * De regel van een oefening in het overzicht: alles behalve de inhoud, plus het aantal
 * items. Zo blijft een lijst van honderden oefeningen licht.
 */
export function kortVan(ex: Exercise): OefeningKort {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- de inhoud blijft er bewust uit
  const { content, ...rest } = ex;
  // Een oud document kan velden missen; aangevuld telt het zonder te struikelen.
  return { ...rest, aantal: aantalItems(vulInhoudAan(ex)) };
}

/** Het aantal items, van een volledige oefening of van haar regel in het overzicht. */
export function aantalVan(ex: Exercise | OefeningKort): number {
  return "content" in ex ? aantalItems(ex) : ex.aantal;
}
