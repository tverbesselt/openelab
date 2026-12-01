"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

/*
 * Eén manier om gegevens op te halen, voor alle pagina's.
 *
 * Elke vraag heeft een sleutel ("overzicht:<uid>", "oefening:<id>"). Wat onder een sleutel
 * binnenkwam, blijft in het geheugen zolang het tabblad open staat:
 *  - twee onderdelen die hetzelfde vragen, halen het één keer op;
 *  - wie naar een andere pagina gaat en terugkomt, ziet meteen wat er al was;
 *  - na een minuut, of zodra de app zelf iets wegschreef dat de sleutel raakt (`verouder`),
 *    haalt de volgende pagina die erom vraagt het opnieuw op, met het oude nog in beeld.
 *
 * Een pagina die net zelf iets wijzigde, zet het resultaat met `zet`: dat kost geen
 * leesbeurt en iedereen die de sleutel volgt, ziet het meteen.
 */

/** Hoe lang iets als vers geldt. Daarna haalt een nieuwe pagina het op de achtergrond opnieuw op. */
export const HOUDBAAR_MS = 60_000;

/** Wat een onderdeel van een sleutel te zien krijgt. Verandert alleen als er iets wijzigt. */
export interface Stand<T> {
  /** Nog niet geladen: undefined. */
  data: T | undefined;
  /** De laatste fout, zolang er geen nieuwere gegevens zijn. */
  fout: unknown;
}

interface Vak {
  stand: Stand<unknown>;
  /** Wanneer de gegevens binnenkwamen; 0 als ze er nog niet zijn. */
  op: number;
  verouderd: boolean;
  bezig: Promise<void> | null;
  luisteraars: Set<() => void>;
}

const LEEG: Stand<unknown> = Object.freeze({ data: undefined, fout: undefined });
const vakken = new Map<string, Vak>();

function vak(sleutel: string): Vak {
  let v = vakken.get(sleutel);
  if (!v) {
    v = { stand: LEEG, op: 0, verouderd: false, bezig: null, luisteraars: new Set() };
    vakken.set(sleutel, v);
  }
  return v;
}

function meld(v: Vak, stand: Stand<unknown>) {
  v.stand = stand;
  for (const luisteraar of v.luisteraars) luisteraar();
}

/** De stand van een sleutel op dit moment. */
export function standVan<T>(sleutel: string): Stand<T> {
  return (vakken.get(sleutel)?.stand ?? LEEG) as Stand<T>;
}

/** Moet deze sleutel (opnieuw) opgehaald worden? */
export function isVerouderd(sleutel: string, nu = Date.now()): boolean {
  const v = vakken.get(sleutel);
  return !v || v.op === 0 || v.verouderd || nu - v.op > HOUDBAAR_MS;
}

/**
 * Haalt de gegevens van een sleutel op. Loopt er al een vraag voor deze sleutel, dan wacht
 * deze mee in plaats van een tweede te sturen. Gooit nooit: een fout komt in de stand.
 */
export function haalOp<T>(sleutel: string, haal: () => Promise<T>): Promise<void> {
  const v = vak(sleutel);
  if (v.bezig) return v.bezig;
  v.bezig = haal()
    .then((data) => {
      v.op = Date.now();
      v.verouderd = false;
      meld(v, { data, fout: undefined });
    })
    .catch((fout) => {
      console.error(`Ophalen van ${sleutel} mislukt`, fout);
      // Wat er al stond, blijft staan: oude gegevens zijn beter dan een leeg scherm.
      meld(v, { data: v.stand.data, fout });
    })
    .finally(() => {
      v.bezig = null;
    });
  return v.bezig;
}

/** Zet de gegevens van een sleutel zonder op te halen, na een eigen wijziging. */
export function zet<T>(sleutel: string, data: T) {
  const v = vak(sleutel);
  v.op = Date.now();
  v.verouderd = false;
  meld(v, { data, fout: undefined });
}

/**
 * Wat onder dit voorvoegsel staat, klopt mogelijk niet meer: de volgende pagina die erom
 * vraagt, haalt het opnieuw op. Wat nu in beeld staat, blijft staan tot dan.
 */
export function verouder(voorvoegsel: string) {
  for (const [sleutel, v] of vakken) if (sleutel.startsWith(voorvoegsel)) v.verouderd = true;
}

/** Alles vergeten, bijvoorbeeld bij afmelden. */
export function vergeetAlles() {
  for (const v of vakken.values()) {
    v.op = 0;
    v.verouderd = false;
    meld(v, LEEG);
  }
}

function volg(sleutel: string, luisteraar: () => void): () => void {
  const v = vak(sleutel);
  v.luisteraars.add(luisteraar);
  return () => v.luisteraars.delete(luisteraar);
}

const niets = () => () => {};
const leeg = () => LEEG;

export interface Gegevens<T> {
  /** De gegevens, of undefined zolang ze er nog niet zijn. */
  data: T | undefined;
  /** Er is nog niets te tonen: de eerste keer ophalen loopt, of de sleutel is nog niet bekend. */
  laden: boolean;
  /** Ophalen mislukte en er is niets ouders om te tonen. */
  fout: unknown;
  /** Haal opnieuw op, wat er ook in het geheugen staat. */
  vernieuw: () => Promise<void>;
  /** Zet het resultaat van een eigen wijziging, zonder op te halen. */
  zet: (data: T) => void;
}

/**
 * De gegevens onder een sleutel, opgehaald met `haal` als ze er nog niet zijn of verouderd
 * zijn. Met `null` als sleutel wacht het onderdeel: handig zolang de aanmelding nog niet
 * bekend is.
 */
export function useGegevens<T>(sleutel: string | null, haal: () => Promise<T>): Gegevens<T> {
  // De laatste versie van de ophaalfunctie, zonder dat ze het effect opnieuw start.
  const haalNu = useRef(haal);
  haalNu.current = haal;

  const stand = useSyncExternalStore(
    sleutel ? (luisteraar) => volg(sleutel, luisteraar) : niets,
    sleutel ? () => standVan<T>(sleutel) : (leeg as () => Stand<T>),
    leeg as () => Stand<T>
  );

  useEffect(() => {
    if (sleutel && isVerouderd(sleutel)) haalOp(sleutel, () => haalNu.current());
  }, [sleutel]);

  const vernieuw = useCallback(async () => {
    if (!sleutel) return;
    verouder(sleutel);
    await haalOp(sleutel, () => haalNu.current());
  }, [sleutel]);

  const zetHier = useCallback(
    (data: T) => {
      if (sleutel) zet(sleutel, data);
    },
    [sleutel]
  );

  const geenData = stand.data === undefined;
  return {
    data: stand.data,
    laden: sleutel === null || (geenData && stand.fout === undefined),
    fout: geenData ? stand.fout : undefined,
    vernieuw,
    zet: zetHier,
  };
}
