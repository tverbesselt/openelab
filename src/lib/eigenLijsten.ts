import type { Exercise, FlashcardItem, MatchingPair, OefeningVan, WordTrainerItem } from "./types";
import { STANDAARD_TAAL } from "./spraak";

/*
 * Eigen lijsten van een cursist: woorden of vragen met hun betekenis of antwoord, die hij
 * zelf intypt om mee te oefenen.
 *
 * Eén lijst, verschillende manieren van oefenen: flashcards, woordtrainer of koppelen. De
 * kaarten houden in elke vorm hetzelfde id, zodat de herhaalplanning één geheel blijft.
 *
 * Een eigen lijst is strikt privé. Ze staat onder het account van de cursist
 * (cursisten/{uid}/lijsten/{id}), niet bij het materiaal van leraren: ze heeft geen code,
 * komt in geen enkele lijst van iemand anders en niemand anders kan ze openen.
 */

export interface EigenKaart {
  id: string;
  /** Het woord of de vraag. */
  voor: string;
  /** De betekenis of het antwoord. */
  achter: string;
}

export interface EigenLijst {
  id: string;
  titel: string;
  /** De taal van de voorkant, voor de voorleesknop. */
  taal: string;
  /** De taal van de achterkant. */
  betekenisTaal: string;
  kaarten: EigenKaart[];
  gemaaktOp: string;
  bijgewerktOp: string;
}

export const MAX_KAARTEN = 200;
export const MAX_TEKENS = 200;
export const MAX_TITEL = 100;
/** Zoveel eigen lijsten houdt een cursist hoogstens bij. */
export const MAX_LIJSTEN = 100;
/** Met minder kaarten valt er niets te oefenen. */
export const MIN_KAARTEN = 2;

/** Het id van een eigen lijst begint zo: daaraan herkent de herhaalpagina ze. */
const VOORVOEGSEL = "eigen-";

export function isEigenLijstId(id: string): boolean {
  return id.startsWith(VOORVOEGSEL);
}

function willekeurig(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function nieuwLijstId(): string {
  return `${VOORVOEGSEL}${willekeurig()}`;
}

/** Een id voor een nieuwe kaart dat in deze lijst nog niet voorkomt. */
export function nieuwKaartId(bestaand: { id: string }[]): string {
  const bezet = new Set(bestaand.map((k) => k.id));
  let n = bestaand.length + 1;
  while (bezet.has(`k${n}`)) n++;
  return `k${n}`;
}

/**
 * Wat de cursist intypte, klaar om te bewaren: witruimte weg, te lange tekst ingekort, en
 * rijen waar een kant leeg bleef, vallen weg. Een rij die helemaal leeg is, is geen fout.
 */
export function schoneKaarten(kaarten: EigenKaart[]): EigenKaart[] {
  return kaarten
    .map((k) => ({ id: k.id, voor: k.voor.trim().slice(0, MAX_TEKENS), achter: k.achter.trim().slice(0, MAX_TEKENS) }))
    .filter((k) => k.voor && k.achter)
    .slice(0, MAX_KAARTEN);
}

/** Rijen waar maar één kant ingevuld is: daar wil de cursist nog iets aan doen. */
export function halveKaarten(kaarten: EigenKaart[]): number {
  return kaarten.filter((k) => !!k.voor.trim() !== !!k.achter.trim()).length;
}

/** Waarom de lijst zo nog niet bewaard kan worden, of een lege tekst als alles klopt. */
export function watOntbreekt(titel: string, kaarten: EigenKaart[]): string {
  if (!titel.trim()) return "Geef je lijst een naam.";
  if (halveKaarten(kaarten) > 0) return "Bij een kaart is maar één kant ingevuld. Vul de andere kant in, of maak de kaart leeg.";
  if (schoneKaarten(kaarten).length < MIN_KAARTEN) return `Vul minstens ${MIN_KAARTEN} kaarten in.`;
  return "";
}

/* ── Dezelfde kaarten in de vorm van elke werkvorm ─────────────────────── */

export function alsFlashcards(lijst: EigenLijst): FlashcardItem[] {
  return lijst.kaarten.map((k) => ({ id: k.id, front: k.voor, back: k.achter }));
}

export function alsWoorden(lijst: EigenLijst): WordTrainerItem[] {
  return lijst.kaarten.map((k) => ({ id: k.id, word: k.voor, translation: k.achter }));
}

export function alsParen(lijst: EigenLijst): MatchingPair[] {
  return lijst.kaarten.map((k) => ({ id: k.id, left: k.voor, right: k.achter }));
}

/** De talen voor de voorleesknop, zoals de spelers ze verwachten. */
export function spelerInstellingen(lijst: Pick<EigenLijst, "taal" | "betekenisTaal">): Exercise["didacticConfig"] {
  return {
    showImmediateFeedback: true,
    allowRetryMissed: true,
    enableGamification: false,
    spraakTaal: lijst.taal || STANDAARD_TAAL,
    betekenisTaal: lijst.betekenisTaal || STANDAARD_TAAL,
  };
}

/**
 * De lijst als een set flashcards, voor de herhaalpagina: die werkt met oefeningen en zoekt
 * daarin de kaart achter elke herhaling.
 */
export function lijstAlsOefening(lijst: EigenLijst, maker: string): OefeningVan<"flashcard"> {
  return {
    id: lijst.id,
    type: "flashcard",
    title: lijst.titel,
    description: "",
    category: "practice",
    didacticGoal: "automate",
    creatorName: maker,
    visibility: "prive",
    shareCode: "",
    didacticConfig: spelerInstellingen(lijst),
    createdAt: lijst.gemaaktOp,
    tags: [],
    content: { flashcards: alsFlashcards(lijst) },
  };
}
