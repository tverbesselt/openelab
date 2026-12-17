import type { QuizMedia } from "./types";

/*
 * Een begrippenlijst inlezen zoals een leraar ze aanlevert.
 *
 * Wie uit Excel of Word plakt, krijgt tabs tussen de kolommen, niet de puntkomma die het
 * invulveld voorstelt. Dat is precies waar het vroeger misliep: de lijst leek leeg. Daarom
 * aanvaardt Open E-lab tab, puntkomma en komma, in die volgorde.
 */

export interface Begrip {
  word: string;
  /** Leeg als de foto de betekenis is. */
  translation: string;
  /** Een foto bij de betekenis. Daarmee werkt een lijst ook zonder vertaling. */
  beeld?: QuizMedia;
}

/** De foto's die de leraar bij zijn lijst koos, per begrip. */
export type Fotos = Record<string, QuizMedia>;

/**
 * Splitst één regel in begrip en betekenis. Een tab wint van een puntkomma, en een komma
 * gebruiken we alleen als er niets anders staat: betekenissen bevatten vaak zelf een komma
 * ("pomme, la").
 */
function splitsRegel(regel: string): [string, string] | null {
  const scheiders = ["\t", ";"];
  for (const scheider of scheiders) {
    if (regel.includes(scheider)) {
      const [links, ...rest] = regel.split(scheider);
      return [links, rest.join(scheider)];
    }
  }
  // Eén komma: dan is dat duidelijk de scheiding. Meer komma's: te dubbelzinnig.
  const komma = regel.indexOf(",");
  if (komma !== -1 && regel.indexOf(",", komma + 1) === -1) {
    return [regel.slice(0, komma), regel.slice(komma + 1)];
  }
  return null;
}

/** Eén regel uit het invulveld. Zonder scheiding is de hele regel het begrip. */
export interface Regel {
  word: string;
  translation: string;
  /** De regel zoals de leraar ze schreef, om te tonen wat wegvalt. */
  ruw: string;
}

/** Elke regel waar iets op staat, ook als er (nog) geen betekenis bij is. */
export function leesRegels(tekst: string): Regel[] {
  const regels: Regel[] = [];
  for (const ruweRegel of tekst.split("\n")) {
    const ruw = ruweRegel.trim();
    if (!ruw) continue;
    const delen = splitsRegel(ruw);
    regels.push({
      word: (delen ? delen[0] : ruw).trim(),
      translation: delen?.[1].trim() ?? "",
      ruw,
    });
  }
  return regels;
}

export interface Inlezing {
  begrippen: Begrip[];
  /** Regels zonder betekenis en zonder foto; die vallen weg. */
  overgeslagen: string[];
}

/**
 * Een begrip telt mee als het een betekenis heeft of een foto. Zonder `fotos` moet elke
 * regel dus een betekenis hebben, zoals in een Woordrace.
 */
export function leesBegrippen(tekst: string, fotos: Fotos = {}): Inlezing {
  const begrippen: Begrip[] = [];
  const overgeslagen: string[] = [];

  for (const regel of leesRegels(tekst)) {
    const beeld = regel.word ? fotos[regel.word] : undefined;
    if (regel.word && (regel.translation || beeld)) {
      begrippen.push({ word: regel.word, translation: regel.translation, ...(beeld && { beeld }) });
    } else {
      overgeslagen.push(regel.ruw);
    }
  }

  return { begrippen, overgeslagen };
}

/**
 * En terug: `begrip;betekenis`, één per regel, om een bestaande lijst aan te passen. Een
 * begrip met alleen een foto staat er als het woord alleen. Staat er een komma in, dan
 * sluit een puntkomma de regel af: anders lezen we die komma als de scheiding.
 */
export function schrijfBegrippen(begrippen: Begrip[]): string {
  return begrippen
    .map((b) => (b.translation || b.word.includes(",") ? `${b.word};${b.translation}` : b.word))
    .join("\n");
}

/** De foto's uit een bestaande lijst, om het formulier mee te starten. */
export function fotosVan(begrippen: Begrip[]): Fotos {
  const fotos: Fotos = {};
  for (const b of begrippen) if (b.beeld) fotos[b.word.trim()] = b.beeld;
  return fotos;
}
