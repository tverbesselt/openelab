import type { DidacticGoal, Exercise, ExerciseCategory, ExerciseType, Lesmap } from "./types";
import type { Eigenaar } from "./labels";
import { WERKVORMEN } from "@/werkvormen/register";
import { vulInhoudAan } from "./oefeningInhoud";

/*
 * Materiaal bewaren als bestand en weer inlezen.
 *
 * Zo neemt een leraar zijn materiaal mee (een reservekopie, een andere school, een collega
 * buiten Open E-lab) en zet hij het er later weer in. In het bestand zit alleen wat de
 * oefening is: de titel, de inhoud, het vak. Niet van wie ze is, niet haar code en niet wie
 * ze mag zien. Wie een bestand inleest, wordt de maker van nieuw, privé materiaal.
 *
 * Een bestand komt van buiten. Alles wat erin staat, wordt daarom nagekeken voor het in de
 * app komt: onbekende werkvormen en kapotte inhoud vallen eruit, en een link die niet naar
 * een gewone webpagina of een ingesloten beeld wijst, verdwijnt.
 */

export const FORMAAT = "open-e-lab";
export const VERSIE = 1;
/** Zoveel oefeningen leest de app hoogstens uit één bestand. */
export const MAX_OEFENINGEN = 200;
/** Groter dan dit openen we niet: het is dan geen bestand van Open E-lab. */
export const MAX_BYTES = 20 * 1024 * 1024;
/** Eén oefening past in één document van de databank. */
const MAX_PER_OEFENING = 900_000;

/** Een oefening zoals ze in een bestand staat: zonder maker, code of zichtbaarheid. */
export interface UitgevoerdeOefening {
  type: ExerciseType;
  title: string;
  description: string;
  category: ExerciseCategory;
  didacticGoal: DidacticGoal;
  didacticConfig: Exercise["didacticConfig"];
  tags: string[];
  vak?: string;
  cover?: Exercise["cover"];
  bron?: string;
  content: Exercise["content"];
}

export interface Uitwisselbestand {
  formaat: typeof FORMAAT;
  versie: number;
  gemaaktOp: string;
  /** Als het bestand een hele map is: haar naam en beschrijving. */
  map?: { title: string; description: string };
  oefeningen: UitgevoerdeOefening[];
}

export function uitgevoerd(ex: Exercise): UitgevoerdeOefening {
  return {
    type: ex.type,
    title: ex.title,
    description: ex.description,
    category: ex.category,
    didacticGoal: ex.didacticGoal,
    didacticConfig: ex.didacticConfig,
    tags: ex.tags,
    ...(ex.vak && { vak: ex.vak }),
    ...(ex.cover && { cover: ex.cover }),
    ...(ex.bron && { bron: ex.bron }),
    content: ex.content,
  };
}

/** De tekst van het bestand, leesbaar ingesprongen: een leraar mag zien wat erin staat. */
export function alsBestand(oefeningen: Exercise[], map?: Pick<Lesmap, "title" | "description">): string {
  const bestand: Uitwisselbestand = {
    formaat: FORMAAT,
    versie: VERSIE,
    gemaaktOp: new Date().toISOString(),
    ...(map && { map: { title: map.title, description: map.description ?? "" } }),
    oefeningen: oefeningen.map(uitgevoerd),
  };
  return JSON.stringify(bestand, null, 2);
}

/* ── Inlezen ───────────────────────────────────────────────────────────── */

export interface Ingelezen {
  oefeningen: UitgevoerdeOefening[];
  map?: { title: string; description: string };
  /** Wat er niet bij is, met waarom. Voor de leraar, in gewone woorden. */
  overgeslagen: string[];
}

const LESFASES: DidacticGoal[] = ["activate", "automate", "check", "reflect", "facilitate"];
const CATEGORIEEN: ExerciseCategory[] = ["practice", "quiz", "live", "language", "media", "collaboration", "tool"];

/** Velden waar een adres in staat. Wat daar niet veilig is, valt weg. */
const ADRESVELDEN = new Set(["url", "audio", "image", "licentieUrl", "makerUrl", "pagina", "origineel"]);
/** Een gewone webpagina, of een ingesloten foto of geluidsfragment. Niets waar code in kan zitten. */
const VEILIG_ADRES = /^(https:\/\/|data:(image\/(png|jpeg|webp|gif)|audio\/[a-z0-9.+-]+)[;,])/i;

function isObject(waarde: unknown): waarde is Record<string, unknown> {
  return typeof waarde === "object" && waarde !== null && !Array.isArray(waarde);
}

/** Een kopie zonder onveilige adressen en zonder velden die bij JavaScript zelf horen. */
function schoon(waarde: unknown, diepte = 0): unknown {
  if (diepte > 12) return null;
  if (Array.isArray(waarde)) return waarde.map((item) => schoon(item, diepte + 1));
  if (!isObject(waarde)) return waarde;
  const uit: Record<string, unknown> = {};
  for (const [veld, inhoud] of Object.entries(waarde)) {
    if (veld === "__proto__" || veld === "constructor" || veld === "prototype") continue;
    if (ADRESVELDEN.has(veld) && typeof inhoud === "string" && !VEILIG_ADRES.test(inhoud.trim())) continue;
    uit[veld] = schoon(inhoud, diepte + 1);
  }
  return uit;
}

function tekst(waarde: unknown, max: number): string {
  return typeof waarde === "string" ? waarde.slice(0, max) : "";
}

/**
 * Heeft de inhoud de vorm die de werkvorm verwacht? We vergelijken met een lege oefening
 * van dezelfde werkvorm: waar die een lijst heeft, moet hier ook een lijst staan.
 */
function inhoudKlopt(type: ExerciseType, content: Record<string, unknown>): boolean {
  const leeg = vulInhoudAan({ type, content: {} } as unknown as Exercise).content as Record<string, unknown>;
  for (const [veld, voorbeeld] of Object.entries(leeg)) {
    const waarde = content[veld];
    if (waarde === undefined || waarde === null) continue;
    if (Array.isArray(voorbeeld)) {
      if (!Array.isArray(waarde)) return false;
      if (!waarde.every((item) => typeof item === "string" || isObject(item))) return false;
    } else if (typeof voorbeeld !== typeof waarde || Array.isArray(waarde)) {
      return false;
    }
  }
  return true;
}

function leesOefening(ruw: unknown, nummer: number): UitgevoerdeOefening | string {
  if (!isObject(ruw)) return `Oefening ${nummer}: geen oefening.`;
  const titel = tekst(ruw.title, 200).trim();
  const naam = titel ? `"${titel}"` : `Oefening ${nummer}`;
  const type = ruw.type as ExerciseType;
  if (typeof type !== "string" || !Object.prototype.hasOwnProperty.call(WERKVORMEN, type)) {
    return `${naam}: deze werkvorm kent Open E-lab niet.`;
  }
  if (!titel) return `${naam}: zonder titel.`;
  const content = schoon(ruw.content);
  if (!isObject(content) || !inhoudKlopt(type, content)) return `${naam}: de inhoud is onleesbaar.`;

  const config = isObject(ruw.didacticConfig) ? ruw.didacticConfig : {};
  const cover = schoon(ruw.cover);
  const oefening: UitgevoerdeOefening = {
    type,
    title: titel,
    description: tekst(ruw.description, 1000),
    category: CATEGORIEEN.includes(ruw.category as ExerciseCategory) ? (ruw.category as ExerciseCategory) : "practice",
    didacticGoal: LESFASES.includes(ruw.didacticGoal as DidacticGoal)
      ? (ruw.didacticGoal as DidacticGoal)
      : WERKVORMEN[type].lesfase,
    didacticConfig: {
      showImmediateFeedback: config.showImmediateFeedback !== false,
      allowRetryMissed: config.allowRetryMissed !== false,
      enableGamification: config.enableGamification === true,
      ...(config.tweedeKans === true && { tweedeKans: true }),
      ...(typeof config.timerSeconds === "number" && { timerSeconds: config.timerSeconds }),
      ...(typeof config.spraakTaal === "string" && { spraakTaal: config.spraakTaal.slice(0, 20) }),
      ...(typeof config.betekenisTaal === "string" && { betekenisTaal: config.betekenisTaal.slice(0, 20) }),
      ...(config.betekenisEerst === true && { betekenisEerst: true }),
      ...(config.spreekVanzelf === true && { spreekVanzelf: true }),
    },
    tags: Array.isArray(ruw.tags)
      ? ruw.tags.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 60)).slice(0, 20)
      : [],
    ...(tekst(ruw.vak, 80).trim() && { vak: tekst(ruw.vak, 80).trim() }),
    ...(isObject(cover) && typeof cover.url === "string" && { cover: cover as unknown as Exercise["cover"] }),
    ...(tekst(ruw.bron, 200) && { bron: tekst(ruw.bron, 200) }),
    content: vulInhoudAan({ type, content } as unknown as Exercise).content,
  };
  if (JSON.stringify(oefening).length > MAX_PER_OEFENING) {
    return `${naam}: te groot. Haal foto's of geluid uit de oefening en probeer opnieuw.`;
  }
  return oefening;
}

/** Leest de tekst van een bestand. Gooit een fout met uitleg als het geen bestand van Open E-lab is. */
export function leesBestand(inhoud: string): Ingelezen {
  let ruw: unknown;
  try {
    ruw = JSON.parse(inhoud);
  } catch {
    throw new Error("Dit bestand kunnen we niet lezen. Kies een bestand dat je in Open E-lab bewaarde.");
  }
  if (!isObject(ruw) || ruw.formaat !== FORMAAT || !Array.isArray(ruw.oefeningen)) {
    throw new Error("Dit is geen bestand van Open E-lab. Kies een bestand dat je hier bewaarde.");
  }
  if (typeof ruw.versie === "number" && ruw.versie > VERSIE) {
    throw new Error("Dit bestand komt uit een nieuwere versie van Open E-lab en kan hier nog niet in.");
  }

  const oefeningen: UitgevoerdeOefening[] = [];
  const overgeslagen: string[] = [];
  ruw.oefeningen.slice(0, MAX_OEFENINGEN).forEach((item, index) => {
    const gelezen = leesOefening(item, index + 1);
    if (typeof gelezen === "string") overgeslagen.push(gelezen);
    else oefeningen.push(gelezen);
  });
  if (ruw.oefeningen.length > MAX_OEFENINGEN) {
    overgeslagen.push(
      `Er zitten ${ruw.oefeningen.length} oefeningen in het bestand; we lezen de eerste ${MAX_OEFENINGEN}.`
    );
  }

  const map =
    isObject(ruw.map) && tekst(ruw.map.title, 200).trim()
      ? { title: tekst(ruw.map.title, 200).trim(), description: tekst(ruw.map.description, 500) }
      : undefined;
  return { oefeningen, map, overgeslagen };
}

/** Wat ingelezen is, als nieuw privé materiaal van deze leraar, elk met een eigen code. */
export function alsNieuwMateriaal(
  ingelezen: UitgevoerdeOefening[],
  maker: Eigenaar,
  nieuweCode: () => string
): Exercise[] {
  const nu = Date.now();
  const vandaag = new Date().toISOString().split("T")[0];
  return ingelezen.map(
    (oefening, index) =>
      ({
        ...oefening,
        id: `import-${nu}-${index}`,
        creatorName: maker.naam,
        creatorId: maker.id,
        visibility: "prive",
        shareCode: nieuweCode(),
        createdAt: vandaag,
      }) as Exercise
  );
}
