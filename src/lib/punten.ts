import type { Puntenkeuze } from "@/lib/types";

/*
 * Op punten. Een leraar zet een oefening die zichzelf verbetert op punten: "op 10" of
 * "op 20", met de eerste of de beste poging. Elk item weegt even zwaar.
 *
 * Open E-lab bewaart zelf geen punten op naam. De cursist ziet zijn score; komt hij via een
 * Moodle-activiteit binnen, dan gaat ze naar het cijferboek van Moodle (LTI Assignment and
 * Grade Services, zie src/app/api/lti/score). Pure functies, getest in tests/unit/punten.test.ts.
 * Ze hangen niet van het register af, zodat ook de server ze gebruikt. Welke werkvorm op
 * punten kan, staat in het register (kanOpPunten, puntenVan).
 */

/** Wat het formulier voorstelt als de leraar "Op punten" aanzet. */
export const STANDAARD_PUNTEN: Puntenkeuze = { op: 10, poging: "eerste" };

/** De totalen die de leraar met één klik kiest; een ander getal typt hij zelf. */
export const VASTE_TOTALEN = [10, 20, 100] as const;

export const MAX_TOTAAL = 1000;

/**
 * Maakt van wat er bewaard staat een geldige keuze, of null. Een totaal moet een geheel
 * getal tussen 1 en 1000 zijn; een onbekende poging wordt de eerste.
 */
export function geldigePunten(ruw: unknown): Puntenkeuze | null {
  if (!ruw || typeof ruw !== "object") return null;
  const r = ruw as Record<string, unknown>;
  const op = typeof r.op === "number" ? Math.round(r.op) : NaN;
  if (!Number.isFinite(op) || op < 1 || op > MAX_TOTAAL) return null;
  return { op, poging: r.poging === "beste" ? "beste" : "eerste" };
}

/**
 * De score op het totaal van de leraar, afgerond op een tiende: 7 juist van 9, op 20, is
 * 15,6. Moodle krijgt de ruwe telling (juist en totaal) en rekent zelf om naar zijn kolom.
 */
export function omgerekend(juist: number, totaal: number, op: number): number {
  if (totaal <= 0) return 0;
  const deel = Math.min(Math.max(juist, 0), totaal) / totaal;
  return Math.round(deel * op * 10) / 10;
}

/** Een score zoals een Vlaming ze leest: "15,6" of "14". */
export function toonScore(score: number): string {
  return score.toLocaleString("nl-BE", { maximumFractionDigits: 1 });
}

/**
 * Moet deze score naar Moodle, gezien wat er al staat? Bij de eerste poging alleen als er
 * nog niets staat; bij de beste poging alleen als ze hoger is. `vorige` is het deel (0 tot 1)
 * dat Moodle al heeft, of null als er nog geen cijfer is.
 */
export function moetDoorgeven(
  poging: Puntenkeuze["poging"],
  nieuw: { juist: number; totaal: number },
  vorige: number | null
): boolean {
  if (nieuw.totaal <= 0) return false;
  if (vorige === null) return true;
  if (poging === "eerste") return false;
  return nieuw.juist / nieuw.totaal > vorige + 1e-9;
}
