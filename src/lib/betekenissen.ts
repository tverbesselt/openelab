import { normaliseerAntwoord } from "@/lib/typantwoord";

/*
 * Woorden met een gedeelde vertaling.
 *
 * In een woordenlijst staat vaak "aangezien" bij puisque, "gezien, aangezien" bij vu que en
 * "aangezien, omdat" bij comme. Vraag je dan "aangezien", dan zijn er drie goede antwoorden.
 * Dit bestand leest wat een leraar in één vakje schrijft als een reeks losse betekenissen,
 * zodat de werkvormen weten welke woorden elkaar overlappen:
 *
 *  - "dus, dan" en "fiets / rijwiel": elk deel is een betekenis.
 *  - "opdat (+ subj.)": wat los tussen haakjes staat, is uitleg en telt niet mee.
 *  - "le/la collègue" en "ami(e)": elke vorm telt.
 */

const MAX_VORMEN = 24;

/** Eén deel zonder komma's: "le/la benjamin(e)" wordt elke vorm die je kan schrijven. */
function vormenVan(deel: string): string[] {
  let vormen = [""];
  for (const stuk of deel.split(/\s+/).filter(Boolean)) {
    const keuzes = new Set<string>();
    for (const optie of stuk.split("/").filter(Boolean)) {
      // Haakjes vast aan een woord zijn een uitgang die erbij mag: ami(e) is ami of amie.
      keuzes.add(optie.replace(/\([^)]*\)/g, ""));
      keuzes.add(optie.replace(/[()]/g, ""));
    }
    keuzes.delete("");
    if (keuzes.size === 0) continue;
    const langer: string[] = [];
    for (const begin of vormen) {
      for (const keuze of keuzes) {
        if (langer.length < MAX_VORMEN) langer.push(begin ? `${begin} ${keuze}` : keuze);
      }
    }
    vormen = langer;
  }
  return vormen.filter(Boolean);
}

/**
 * Alles wat als antwoord goed is voor wat de leraar schreef. De eerste is de vorm om te
 * tonen of voor te lezen; de letterlijke tekst staat er altijd bij.
 */
export function betekenissen(tekst: string): string[] {
  const heel = tekst.trim();
  // Uitleg die los tussen haakjes staat, hoort niet bij het antwoord: "(+ subj.)", "(m.)", "(s…)".
  const zonderUitleg = heel.replace(/(^|\s)\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const uit = new Set<string>();
  for (const deel of zonderUitleg.split(/\s*[,;]\s*|\s+\/\s+/)) {
    for (const vorm of vormenVan(deel)) uit.add(vorm);
  }
  if (zonderUitleg) uit.add(zonderUitleg);
  if (heel) uit.add(heel);
  return [...uit];
}

/** De betekenissen om te vergelijken: zonder hoofdletters, accenten en slotleestekens. */
export function betekenisSleutels(tekst: string): Set<string> {
  return new Set(betekenissen(tekst).map(normaliseerAntwoord).filter(Boolean));
}

/** Hebben deze twee teksten een betekenis gemeen? "dus, dan" en "dan, daarna" wel. */
export function deeltBetekenis(a: string, b: string): boolean {
  const vanA = betekenisSleutels(a);
  for (const sleutel of betekenisSleutels(b)) if (vanA.has(sleutel)) return true;
  return false;
}

/**
 * Gaf de leraar zelf al een tip om gelijke woorden uit elkaar te houden, zoals "wensen (s…)"?
 * Dan is er maar één antwoord bedoeld.
 */
export function heeftTip(tekst: string): boolean {
  return /\([^)]*(…|\.\.\.)[^)]*\)/.test(tekst);
}

/**
 * De andere items uit de lijst die bij deze vraag even goed passen: hun vraagkant deelt een
 * betekenis met wat de cursist nu ziet. Leeg als de leraar een tip bij de vraag zette.
 */
export function andereJuiste<T>(
  item: T,
  alle: T[],
  vraagVan: (item: T) => string,
  antwoordVan: (item: T) => string
): T[] {
  const vraag = vraagVan(item);
  if (heeftTip(vraag)) return [];
  const sleutels = betekenisSleutels(vraag);
  const eigen = normaliseerAntwoord(antwoordVan(item));
  const gezien = new Set([eigen]);
  const uit: T[] = [];
  for (const ander of alle) {
    if (ander === item) continue;
    const antwoord = normaliseerAntwoord(antwoordVan(ander));
    if (gezien.has(antwoord)) continue;
    let deelt = false;
    for (const sleutel of betekenisSleutels(vraagVan(ander))) {
      if (sleutels.has(sleutel)) {
        deelt = true;
        break;
      }
    }
    if (!deelt) continue;
    gezien.add(antwoord);
    uit.push(ander);
  }
  return uit;
}
