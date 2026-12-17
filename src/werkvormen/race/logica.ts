import type { RaceVoortgang, RaceWoord, Woordrace } from "@/lib/types";
import { normaliseerAntwoord } from "@/lib/typantwoord";
import type { Begrip } from "@/lib/begrippen";
import { andereJuiste, betekenisSleutels, betekenissen } from "@/lib/betekenissen";

/*
 * De regels van de Woordrace, zonder scherm.
 *
 * Elk woord klimt een ladder van drie treden: herkennen in beide richtingen en dan zelf
 * schrijven. Dat is de kern van wat Duolingo goed doet: telkens ophalen uit het geheugen, en
 * pas moeilijker als het makkelijke lukt. De ladder is bewust kort: met vijf treden vroeg een
 * circuit van tien woorden vijftig juiste antwoorden, en dat reed niemand uit. Wat we bewust niet overnemen: tijdsdruk, levens, punten en ranglijsten.
 * De wagen op de baan toont alleen hoeveel van het level je al kent. Je rijdt alleen.
 */

/** De treden, van makkelijk naar moeilijk. De plaats in deze lijst is het nummer van de trede. */
export const TREDEN = ["kiesAB", "kiesBA", "typBA"] as const;
export type Trede = (typeof TREDEN)[number];

/** Een woord op deze trede is gekend: het heeft de hele ladder gehad. */
export const GEKEND = TREDEN.length;

export const MIN_WOORDEN = 4;
export const MAX_WOORDEN = 300;
export const PER_LEVEL_KEUZES = [5, 8, 10, 12, 15, 20];

/** Op welke trede elk woord staat. Een woord dat ontbreekt, staat op 0. */
export type Stand = Record<string, number>;

export function tredeVan(stand: Stand, id: string): number {
  const t = stand[id];
  return typeof t === "number" && t > 0 ? Math.min(GEKEND, Math.floor(t)) : 0;
}

/** De lijst in levels: het laatste level mag korter zijn, maar nooit maar één of twee woorden. */
export function levelsVan(race: Pick<Woordrace, "woorden" | "perLevel">): RaceWoord[][] {
  const per = Math.max(MIN_WOORDEN, race.perLevel || 10);
  const levels: RaceWoord[][] = [];
  for (let i = 0; i < race.woorden.length; i += per) levels.push(race.woorden.slice(i, i + per));
  // Een restje van minder dan vier woorden geeft te weinig keuze: het schuift bij het vorige level.
  if (levels.length > 1 && levels[levels.length - 1].length < MIN_WOORDEN) {
    const rest = levels.pop()!;
    levels[levels.length - 1] = [...levels[levels.length - 1], ...rest];
  }
  return levels;
}

/** Hoeveel woorden van dit level gekend zijn. */
export function aantalGekend(woorden: RaceWoord[], stand: Stand): number {
  return woorden.filter((w) => tredeVan(stand, w.id) >= GEKEND).length;
}

/** Hoe ver de wagen staat: 0 aan de start, 1 over de finish. Elke trede telt even zwaar. */
export function afgelegd(woorden: RaceWoord[], stand: Stand): number {
  if (woorden.length === 0) return 0;
  const som = woorden.reduce((s, w) => s + tredeVan(stand, w.id), 0);
  return som / (woorden.length * GEKEND);
}

/**
 * De teller tijdens de rit: hoeveel juiste antwoorden het level vraagt en hoeveel er al staan.
 * Elk juist antwoord is één stap, zodat de cursist na elk antwoord ziet dat hij vooruitgaat.
 */
export function stappen(woorden: RaceWoord[], stand: Stand): { gezet: number; totaal: number } {
  const gezet = woorden.reduce((som, w) => som + tredeVan(stand, w.id), 0);
  return { gezet, totaal: woorden.length * GEKEND };
}

/** De trede na een antwoord: een omhoog bij juist, een omlaag bij fout. */
export function naAntwoord(trede: number, juist: boolean): number {
  return juist ? Math.min(GEKEND, trede + 1) : Math.max(0, trede - 1);
}

/** De trede die de cursist nu te zien krijgt, voor een woord dat nog niet gekend is. */
export function soortVraag(trede: number): Trede {
  return TREDEN[Math.min(Math.max(0, trede), GEKEND - 1)];
}

/**
 * Welk woord komt nu? Het woord dat het laagst op de ladder staat, zodat het hele level
 * eerst herkent en pas dan schrijft. Een woord dat net aan bod kwam, wacht even: een fout
 * komt terug, maar niet meteen, anders lees je het antwoord gewoon af.
 */
export function kiesVolgende(woorden: RaceWoord[], stand: Stand, recent: string[]): RaceWoord | null {
  const open = woorden.filter((w) => tredeVan(stand, w.id) < GEKEND);
  if (open.length === 0) return null;

  const aantalWacht = Math.min(2, open.length - 1);
  const wacht = aantalWacht > 0 ? recent.slice(-aantalWacht) : [];
  const kandidaten = open.filter((w) => !wacht.includes(w.id));
  const laagste = Math.min(...kandidaten.map((w) => tredeVan(stand, w.id)));
  const opLaagste = kandidaten.filter((w) => tredeVan(stand, w.id) === laagste);
  // Bij gelijke stand: het woord dat het langst geleden aan bod kwam.
  return opLaagste.reduce((beste, w) => (recent.lastIndexOf(w.id) < recent.lastIndexOf(beste.id) ? w : beste));
}

/**
 * Vier keuzes voor een herkenvraag: het juiste antwoord en drie andere uit de lijst, liefst
 * uit hetzelfde level. `kant` is de kant die de cursist moet aanduiden.
 */
export function keuzesVoor(
  woord: RaceWoord,
  level: RaceWoord[],
  alle: RaceWoord[],
  kant: "a" | "b",
  husselaar: <T>(lijst: T[]) => T[] = hussel
): string[] {
  const juist = woord[kant];
  const vraagKant = kant === "a" ? "b" : "a";
  const vraag = betekenisSleutels(woord[vraagKant]);
  const doel = betekenisSleutels(juist);
  const raakt = (tekst: string, sleutels: Set<string>) => {
    for (const s of betekenisSleutels(tekst)) if (sleutels.has(s)) return true;
    return false;
  };
  const gezien = new Set([normaliseerAntwoord(juist)]);
  const anders: string[] = [];
  for (const kandidaat of [...husselaar(level), ...husselaar(alle)]) {
    if (anders.length === 3) break;
    const sleutel = normaliseerAntwoord(kandidaat[kant]);
    if (gezien.has(sleutel)) continue;
    // Een woord dat een betekenis deelt met de vraag of met het antwoord, is ook juist of
    // lijkt het: "aangezien" bij puisque, vu que en comme. Zo'n woord staat nooit bij de keuzes.
    if (raakt(kandidaat[vraagKant], vraag) || raakt(kandidaat[kant], doel)) continue;
    gezien.add(sleutel);
    anders.push(kandidaat[kant]);
  }
  return husselaar([juist, ...anders]);
}

export function hussel<T>(lijst: T[]): T[] {
  const kopie = [...lijst];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

/* ── Spelling ─────────────────────────────────────────────────────────────── */

/** Het aantal letters dat je moet wijzigen, toevoegen of weghalen (Levenshtein). */
export function afstand(a: string, b: string): number {
  if (a === b) return 0;
  let vorige = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const rij = [i];
    for (let j = 1; j <= b.length; j++) {
      rij[j] = Math.min(vorige[j] + 1, rij[j - 1] + 1, vorige[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    vorige = rij;
  }
  return vorige[b.length];
}

/** Hoeveel typfouten "in de buurt" toelaat: één per vijf letters, hoogstens twee. */
export function toegelatenFouten(lengte: number): number {
  return Math.min(2, Math.floor(lengte / 5));
}

/**
 * Een leraar schrijft soms meer goede antwoorden in één vakje: "fiets / rijwiel", "dus, dan",
 * "le/la collègue". Elk deel telt, en uitleg tussen haakjes hoef je niet mee te typen.
 */
export function goedeAntwoorden(antwoord: string): string[] {
  const delen = betekenissen(antwoord);
  return delen.length > 0 ? delen : [antwoord.trim()];
}

/** Bij "exact" tellen alleen hoofdletters en overbodige spaties niet mee. */
function streng(tekst: string): string {
  return tekst.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

export type Oordeel = "juist" | "bijna" | "fout";

/**
 * Beoordeelt een getypt antwoord.
 *  - juist: precies goed.
 *  - bijna: alleen bij "soepel". Het telt als juist, maar de cursist ziet de juiste spelling.
 *  - fout.
 */
export function beoordeel(gegeven: string, antwoord: string, spelling: Woordrace["spelling"]): Oordeel {
  const goed = goedeAntwoorden(antwoord);
  if (!gegeven.trim()) return "fout";
  if (goed.some((g) => streng(g) === streng(gegeven))) return "juist";
  if (spelling === "exact") return "fout";

  const getypt = normaliseerAntwoord(gegeven);
  for (const g of goed) {
    const doel = normaliseerAntwoord(g);
    if (afstand(getypt, doel) <= toegelatenFouten(doel.length)) return "bijna";
  }
  return "fout";
}

/**
 * De cursist typte niet het gevraagde woord, maar een ander woord uit de lijst dat even goed
 * past: "comme" bij "aangezien", waar de lijst hier "puisque" bedoelde. Geeft dat woord terug.
 * `kant` is de kant die de cursist typt.
 */
export function ookJuist(
  gegeven: string,
  woord: RaceWoord,
  alle: RaceWoord[],
  kant: "a" | "b",
  spelling: Woordrace["spelling"]
): RaceWoord | null {
  const vraagKant = kant === "a" ? "b" : "a";
  const anderen = andereJuiste(woord, alle, (w) => w[vraagKant], (w) => w[kant]);
  return anderen.find((w) => beoordeel(gegeven, w[kant], spelling) !== "fout") ?? null;
}

/* ── Woorden uit een lijst ─────────────────────────────────────────────────── */

/**
 * Maakt van een ingelezen lijst de woorden van een race. Bij aanpassen houdt een woord dat
 * er al stond zijn id, zodat de voortgang van een cursist op dat woord blijft staan.
 */
export function woordenUit(begrippen: Begrip[], bestaand: RaceWoord[] = []): RaceWoord[] {
  const vrij = new Map<string, string[]>();
  for (const w of bestaand) {
    const sleutel = `${w.a}\u0000${w.b}`;
    vrij.set(sleutel, [...(vrij.get(sleutel) ?? []), w.id]);
  }
  let teller = bestaand.reduce((max, w) => Math.max(max, Number(w.id.replace(/^rw-/, "")) || 0), 0);
  return begrippen.slice(0, MAX_WOORDEN).map((b) => {
    const id = vrij.get(`${b.word}\u0000${b.translation}`)?.shift() ?? `rw-${++teller}`;
    return { id, a: b.word, b: b.translation };
  });
}

/* ── Voortgang op dit toestel ──────────────────────────────────────────────── */

export type Voortgang = RaceVoortgang;

/** Is hier al iets gebeurd: een piloot gekozen of een woord geoefend? */
export function heeftVoortgang(voortgang: Voortgang | null | undefined): voortgang is Voortgang {
  return !!voortgang && (!!voortgang.piloot || Object.keys(voortgang.stand).length > 0);
}

/**
 * Waar een aangemelde cursist begint. Wat op het account staat, wint: dat is op elk toestel
 * hetzelfde, en een circuit dat hij elders opnieuw begon, komt zo niet vanzelf terug. Staat
 * er nog niets op het account, dan neemt hij mee wat op dit toestel stond: eerst wat hij
 * hier aangemeld reed, anders wat er anoniem gereden werd voor hij zich aanmeldde.
 * `meenemen` zegt dat die stand nog naar het account moet.
 */
export function beginstand(
  opAccount: Voortgang | null,
  opToestel: Voortgang,
  anoniem: Voortgang
): { voortgang: Voortgang; meenemen: boolean } {
  if (opAccount) return { voortgang: opAccount, meenemen: false };
  const lokaal = heeftVoortgang(opToestel) ? opToestel : anoniem;
  return { voortgang: lokaal, meenemen: heeftVoortgang(lokaal) };
}

/** Op het toestel heeft elke aangemelde persoon zijn eigen stand, los van wie anoniem oefent. */
const sleutel = (oefeningId: string, gebruikerId?: string) =>
  `openelab:race:${oefeningId}${gebruikerId ? `:${gebruikerId}` : ""}`;

export function leesVoortgang(oefeningId: string, gebruikerId?: string): Voortgang {
  try {
    const ruw = JSON.parse(localStorage.getItem(sleutel(oefeningId, gebruikerId)) ?? "null") as Partial<Voortgang> | null;
    if (ruw && typeof ruw === "object") {
      return {
        piloot: typeof ruw.piloot === "string" ? ruw.piloot : undefined,
        stand: ruw.stand && typeof ruw.stand === "object" ? ruw.stand : {},
      };
    }
  } catch {
    // Geen opslag (privévenster) of onleesbaar: begin gewoon opnieuw.
  }
  return { stand: {} };
}

export function bewaarVoortgang(oefeningId: string, voortgang: Voortgang, gebruikerId?: string) {
  try {
    localStorage.setItem(sleutel(oefeningId, gebruikerId), JSON.stringify(voortgang));
  } catch {
    // Opslag vol of geblokkeerd: de rit gaat door, alleen onthouden lukt niet.
  }
}
