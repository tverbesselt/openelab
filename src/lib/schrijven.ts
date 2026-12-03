/*
 * De schrijfopdracht: een cursist schrijft een tekst, en de leraar ziet daarna hoe die tekst
 * tot stand kwam. Niet om te betrappen, wel om er een gesprek over te kunnen voeren: wat
 * typte je zelf, wat plakte je, waar bleef je hangen.
 *
 * Het schrijfvlak houdt een logboek bij van elke wijziging. Dit bestand weet hoe zo'n
 * logboek eruitziet, hoe je er de tekst op elk moment uit opbouwt en welke kengetallen
 * eruit volgen. Er zit geen scherm en geen opslag in: alles hier is te testen zonder browser.
 */

/**
 * Waar een stuk tekst vandaan komt:
 *   t  getypt
 *   p  geplakt, of in één keer ingevoegd (bijvoorbeeld gedicteerd of door een hulpmiddel)
 *   v  verplaatst: geknipt of gekopieerd uit de eigen tekst en elders weer geplakt
 *   a  overgenomen uit een antwoord van de schrijfassistent (src/lib/schrijfhulp.ts)
 */
export type Soort = "t" | "p" | "v" | "a";

/**
 * Eén wijziging. Kort gehouden, want een tekst van een uur telt er duizenden.
 *   tijd    milliseconden sinds de cursist begon
 *   positie waar in de tekst
 *   gewist  hoeveel tekens er op die plaats verdwenen
 *   tekst   wat er in de plaats kwam
 *   soort   waar die tekst vandaan komt
 *   duur    hoe lang deze wijziging duurde; meer dan 0 bij typwerk dat samengevoegd is
 */
export type Stap = [tijd: number, positie: number, gewist: number, tekst: string, soort: Soort, duur: number];

/** Typwerk met minder dan dit ertussen is één beweging en wordt één stap. */
const SAMEN_MS = 2_000;

/** Wie zolang niets doet, is aan het nadenken of weg: dat telt niet als schrijftijd. */
export const PAUZE_MS = 60_000;

/**
 * Zoveel tekens in één keer, zonder dat er geplakt werd: dat typte niemand. Het telt als
 * ingevoegd. Een woordsuggestie op een gsm blijft er ruim onder.
 */
export const IN_EEN_KEER = 30;

/** Hoe lang een tekst hoogstens wordt, en hoe groot het logboek. De regels bewaken hetzelfde. */
export const MAX_TEKST = 50_000;
/**
 * Geschatte grootte waarop het schrijfvlak stopt met loggen. Ruim onder wat de regels
 * toelaten (500 000 tekens), en nog altijd tientallen keren een lange tekst.
 */
export const MAX_LOG = 300_000;
export const MAX_NAAM = 40;

/**
 * Hoe lang schrijfwerk bewaard blijft na de laatste keer dat de cursist het bewaarde. Daarna
 * wist Firestore het vanzelf (vervalbeleid op `vervalt`, zie firestore.indexes.json). De
 * regels aanvaarden geen latere vervaldatum dan 190 dagen.
 */
export const SCHRIJFWERK_BEWAARDAGEN = 180;

/** Wat er van één cursist bewaard wordt. Alleen wie de oefening beheert, leest het. */
export interface Schrijfwerk {
  /** Het toestel waarop geschreven werd: één werk per toestel. */
  id: string;
  /** De naam die de cursist zelf koos. */
  naam: string;
  tekst: string;
  /** Het logboek, als JSON van Stap[]. Eén veld: zo blijft het document klein en plat. */
  log: string;
  begonnenOp: string;
  bewaardOp: string;
  ingediend: boolean;
  /**
   * Het gesprek met de schrijfassistent, als JSON van Beurt[] (src/lib/schrijfhulp.ts).
   * Ontbreekt bij een opdracht zonder assistent.
   */
  gesprek?: string;
  /** Het logboek zat vol: de tekst klopt, maar de laatste wijzigingen staan er niet meer in. */
  afgekapt: boolean;
}

/** Het verschil tussen twee versies van de tekst, als één vervanging. Null als er geen is. */
export function verschil(oud: string, nieuw: string): { positie: number; gewist: number; tekst: string } | null {
  if (oud === nieuw) return null;
  const kortste = Math.min(oud.length, nieuw.length);
  let begin = 0;
  while (begin < kortste && oud[begin] === nieuw[begin]) begin++;
  let einde = 0;
  while (einde < kortste - begin && oud[oud.length - 1 - einde] === nieuw[nieuw.length - 1 - einde]) einde++;
  return {
    positie: begin,
    gewist: oud.length - begin - einde,
    tekst: nieuw.slice(begin, nieuw.length - einde),
  };
}

/**
 * Zet een wijziging in het logboek. Doorlopend typen en doorlopend wissen schuiven samen
 * tot één stap, zodat het logboek niet per toetsaanslag groeit.
 */
export function voegToe(log: Stap[], tijd: number, positie: number, gewist: number, tekst: string, soort: Soort): void {
  // Wat in één keer verschijnt zonder dat er geplakt werd, is niet getypt.
  const echt: Soort = soort === "t" && tekst.length >= IN_EEN_KEER ? "p" : soort;
  const vorige = log[log.length - 1];

  if (vorige && echt === "t" && vorige[4] === "t" && tijd - (vorige[0] + vorige[5]) <= SAMEN_MS) {
    const [vTijd, vPositie, vGewist, vTekst] = vorige;
    // Verder typen achter wat er net bij kwam.
    if (gewist === 0 && tekst && vTekst && positie === vPositie + vTekst.length) {
      vorige[3] = vTekst + tekst;
      vorige[5] = tijd - vTijd;
      return;
    }
    // Verder wissen met de terugtoets: telkens één plaats naar links.
    if (!tekst && !vTekst && gewist > 0 && positie + gewist === vPositie) {
      vorige[1] = positie;
      vorige[2] = vGewist + gewist;
      vorige[5] = tijd - vTijd;
      return;
    }
    // Verder wissen met Delete: de positie blijft staan.
    if (!tekst && !vTekst && gewist > 0 && positie === vPositie) {
      vorige[2] = vGewist + gewist;
      vorige[5] = tijd - vTijd;
      return;
    }
  }
  log.push([tijd, positie, gewist, tekst, echt, 0]);
}

/** Leest een bewaard logboek. Wat er niet uitziet als een stap, valt weg. */
export function leesLog(json: string): Stap[] {
  try {
    const ruw: unknown = JSON.parse(json);
    if (!Array.isArray(ruw)) return [];
    return ruw.filter(
      (s): s is Stap =>
        Array.isArray(s) &&
        typeof s[0] === "number" &&
        typeof s[1] === "number" &&
        typeof s[2] === "number" &&
        typeof s[3] === "string" &&
        (s[4] === "t" || s[4] === "p" || s[4] === "v" || s[4] === "a") &&
        typeof s[5] === "number"
    );
  } catch {
    return [];
  }
}

/** Een aaneengesloten stuk tekst met één herkomst. */
export interface Stuk {
  tekst: string;
  soort: Soort;
}

/**
 * De tekst zoals ze was na de eerste `aantal` stappen, met per stuk waar het vandaan komt.
 * Zonder `aantal`: de eindtekst.
 */
export function speelAf(log: Stap[], aantal = log.length): Stuk[] {
  let tekst = "";
  // Naast de tekst loopt een even lange rij met per teken de herkomst.
  let herkomst = "";
  for (let i = 0; i < aantal && i < log.length; i++) {
    const [, positie, gewist, nieuw, soort] = log[i];
    const p = Math.max(0, Math.min(positie, tekst.length));
    const tot = Math.min(tekst.length, p + Math.max(0, gewist));
    tekst = tekst.slice(0, p) + nieuw + tekst.slice(tot);
    herkomst = herkomst.slice(0, p) + soort.repeat(nieuw.length) + herkomst.slice(tot);
  }

  const stukken: Stuk[] = [];
  let begin = 0;
  for (let i = 1; i <= tekst.length; i++) {
    if (i === tekst.length || herkomst[i] !== herkomst[begin]) {
      stukken.push({ tekst: tekst.slice(begin, i), soort: herkomst[begin] as Soort });
      begin = i;
    }
  }
  return stukken;
}

export function tekstVan(stukken: Stuk[]): string {
  return stukken.map((s) => s.tekst).join("");
}

export function telWoorden(tekst: string): number {
  const woorden = tekst.trim().match(/\S+/g);
  return woorden ? woorden.length : 0;
}

export interface Kengetallen {
  woorden: number;
  tekens: number;
  /** Tijd waarin er geschreven werd; pauzes van een minuut of langer tellen niet mee. */
  actieveMs: number;
  /** Van het begin tot de laatste wijziging, pauzes inbegrepen. */
  totaleMs: number;
  /** Hoeveel van de eindtekst getypt, geplakt en verplaatst is, in tekens. */
  getypt: number;
  geplakt: number;
  verplaatst: number;
  /** Hoeveel van de eindtekst uit een antwoord van de assistent komt, en in hoeveel keer. */
  vanAssistent: number;
  overnames: number;
  /** Hoe vaak er geplakt of in één keer ingevoegd werd, en het grootste stuk in tekens. */
  plakmomenten: number;
  grootstePlak: number;
  /** Tekens die onderweg weer verdwenen: een maat voor herschrijven. */
  gewist: number;
  /** Aantal keer dat er een minuut of langer niets gebeurde. */
  pauzes: number;
  /** Getypte woorden per minuut schrijftijd. 0 als er te weinig getypt is om iets te zeggen. */
  woordenPerMinuut: number;
}

export function kengetallen(log: Stap[]): Kengetallen {
  const stukken = speelAf(log);
  const tekst = tekstVan(stukken);
  const lengte = (soort: Soort) => stukken.filter((s) => s.soort === soort).reduce((n, s) => n + s.tekst.length, 0);

  let actieveMs = 0;
  let pauzes = 0;
  let plakmomenten = 0;
  let overnames = 0;
  let grootstePlak = 0;
  let gewist = 0;
  let getypteTekst = "";
  let typMs = 0;
  let vorigEinde: number | null = null;

  for (const [tijd, , weg, nieuw, soort, duur] of log) {
    if (vorigEinde !== null) {
      const stil = tijd - vorigEinde;
      if (stil >= PAUZE_MS) pauzes++;
      else if (stil > 0) actieveMs += stil;
    }
    actieveMs += duur;
    vorigEinde = tijd + duur;
    gewist += weg;
    if (soort === "p" && nieuw) {
      plakmomenten++;
      grootstePlak = Math.max(grootstePlak, nieuw.length);
    }
    if (soort === "a" && nieuw) overnames++;
    if (soort === "t" && nieuw) {
      getypteTekst += nieuw;
      typMs += duur;
    }
  }

  // Het tempo meten we alleen over doorlopend typwerk: daar weten we hoe lang het duurde.
  const typWoorden = getypteTekst.length / 6;
  const woordenPerMinuut = typMs >= 30_000 ? Math.round(typWoorden / (typMs / 60_000)) : 0;

  return {
    woorden: telWoorden(tekst),
    tekens: tekst.length,
    actieveMs,
    totaleMs: vorigEinde ?? 0,
    getypt: lengte("t"),
    geplakt: lengte("p"),
    verplaatst: lengte("v"),
    vanAssistent: lengte("a"),
    overnames,
    plakmomenten,
    grootstePlak,
    gewist,
    pauzes,
    woordenPerMinuut,
  };
}

/** "12 min" of "1 u 05 min", voor de lijst van de leraar. */
export function alsDuur(ms: number): string {
  const minuten = Math.round(ms / 60_000);
  if (minuten < 1) return "minder dan 1 min";
  if (minuten < 60) return `${minuten} min`;
  return `${Math.floor(minuten / 60)} u ${String(minuten % 60).padStart(2, "0")} min`;
}

/** "3:07", voor de tijdlijn. */
export function alsKlok(ms: number): string {
  const seconden = Math.max(0, Math.floor(ms / 1000));
  const uren = Math.floor(seconden / 3600);
  const minuten = Math.floor((seconden % 3600) / 60);
  const rest = String(seconden % 60).padStart(2, "0");
  return uren > 0 ? `${uren}:${String(minuten).padStart(2, "0")}:${rest}` : `${minuten}:${rest}`;
}

/** Een aandeel als percentage van de eindtekst. */
export function aandeel(deel: number, geheel: number): number {
  return geheel > 0 ? Math.round((deel / geheel) * 100) : 0;
}
