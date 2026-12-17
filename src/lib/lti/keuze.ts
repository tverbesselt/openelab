/** Waar /lti/start het ondertekende keuzeverzoek van Moodle bewaart voor /lti/kiezen. */
export const KEUZE_SLEUTEL = "openelab_lti_keuze";

/**
 * Het pad waarop een lancering vanuit Moodle landde. Daar heeft "Terug" in het iframe geen
 * zin: het zou de cursist uit de Moodle-activiteit sturen. Moodle zelf toont de weg terug.
 */
export const LANDING_SLEUTEL = "openelab_lti_landing";

/**
 * Waar /lti/start het cijferticket van een Moodle-activiteit bewaart: per oefening, zodat
 * de oefenpagina weet dat de score naar het cijferboek mag. Zie src/app/api/lti/score.
 */
export function cijferSleutel(oefeningId: string): string {
  return `openelab_lti_cijfer:${oefeningId}`;
}
