"use client";

import { useCallback, useMemo } from "react";
import { firebaseConfigured, getDb, leesLos } from "@/lib/firebase/client";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Exercise, GevolgdeMap, Herhaling, Lesmap, OefeningKort, PlankItem, Vakgroep } from "@/lib/types";
import { kortVan } from "@/lib/oefeningKort";
import type { EigenLijst } from "@/lib/eigenLijsten";
import { maakLokaleDatabank } from "./lokaal";
import { maakFirestoreDatabank } from "./firestore";
import { maakOpslag } from "./opslag";
import type { Opslag } from "./types";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { useGegevens, verouder } from "@/lib/gegevens";

export type { Opslag, CodeDoel } from "./types";
export { generateShortCode, nieuwePincode } from "@/lib/codes";

/**
 * Dé ingang voor alle opslag. Met een Firebase-project praat dit met Firestore en zien
 * leraar en cursist hetzelfde op elk toestel. Zonder project blijft alles in deze browser,
 * met voorbeeldmateriaal erbij. De opslag zelf is in beide gevallen dezelfde (opslag.ts);
 * alleen de databank eronder verschilt.
 */
const kaleOpslag: Opslag = maakOpslag(
  firebaseConfigured
    ? maakFirestoreDatabank(getDb, leesLos)
    : maakLokaleDatabank(
        () => (typeof window === "undefined" ? null : { opslagplaats: window.localStorage, bus: window }),
        () => import("@/lib/mockData").then((m) => m.voorbeeldmateriaal())
      ),
  kortVan
);

/**
 * Wat er in het geheugen van useGegevens niet meer klopt nadat de app iets wegschreef. De
 * volgende pagina die erom vraagt, haalt het dan opnieuw op (zie lib/gegevens.ts).
 */
const VEROUDERT: Partial<Record<keyof Opslag, string[]>> = {
  maakOefeningen: ["overzicht:", "eigen:"],
  wijzigOefening: ["overzicht:", "eigen:", "oefening:"],
  deelOefening: ["overzicht:", "eigen:", "oefening:"],
  vervangOefening: ["overzicht:", "eigen:", "oefening:", "map:"],
  herstelVorigeVersie: ["overzicht:", "eigen:", "oefening:", "map:"],
  verwijderOefening: ["overzicht:", "eigen:", "oefening:", "map:", "prullenbak:"],
  herstelOefening: ["overzicht:", "eigen:", "oefening:", "map:", "prullenbak:"],
  wisOefening: ["overzicht:", "eigen:", "oefening:", "map:", "prullenbak:"],
  maakMap: ["mappen:", "orgmappen:"],
  wijzigMap: ["mappen:", "orgmappen:", "map:"],
  verplaatsMap: ["mappen:", "orgmappen:", "map:"],
  verwijderMap: ["mappen:", "orgmappen:", "map:"],
  verplaatsOefening: ["mappen:", "orgmappen:", "map:"],
  bewaarHerhaling: ["herhalingen:"],
  bewaarHerhalingen: ["herhalingen:"],
  meldGeopend: ["plank:"],
  haalVanPlank: ["plank:"],
  volgMap: ["gevolgd:"],
  ontvolgMap: ["gevolgd:"],
  bewaarEigenLijst: ["lijsten:", "lijst:"],
  wisEigenLijst: ["lijsten:", "lijst:", "herhalingen:"],
  maakVakgroep: ["vakgroepen:", "overzicht:"],
  wijzigVakgroep: ["vakgroepen:", "overzicht:"],
  verlaatVakgroep: ["vakgroepen:", "overzicht:"],
  verwijderVakgroep: ["vakgroepen:", "overzicht:"],
  startSessie: ["sessies:"],
  wijzigSessie: ["sessies:"],
  wisSessie: ["sessies:"],
};

export const opslag: Opslag = new Proxy(kaleOpslag, {
  get(doel, naam) {
    const methode = doel[naam as keyof Opslag];
    const sleutels = VEROUDERT[naam as keyof Opslag];
    if (!sleutels || typeof methode !== "function") return methode;
    return async (...argumenten: unknown[]) => {
      const uit = await (methode as (...a: unknown[]) => Promise<unknown>).apply(doel, argumenten);
      sleutels.forEach(verouder);
      return uit;
    };
  },
});

/** Is het materiaal gedeeld over toestellen, of zit het alleen in deze browser? */
export const opslagGedeeld = firebaseConfigured;

const APPARAAT_SLEUTEL = "openelab_apparaat";

/**
 * Een vast, willekeurig id voor dit toestel. Daarmee stem je in een live-sessie maar
 * één keer, zonder dat je je moet aanmelden.
 */
export function apparaatId(): string {
  if (typeof window === "undefined") return "server";
  let id = localStorage.getItem(APPARAAT_SLEUTEL);
  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(APPARAAT_SLEUTEL, id);
  }
  return id;
}

const LAADFOUT = "We konden je materiaal niet laden. Kijk je verbinding na en probeer opnieuw.";
const GEEN: never[] = [];

/** Wie er kijkt, en de sleutel waaronder zijn gegevens in het geheugen staan. */
function useKijker() {
  const { status, gebruiker } = useAuth();
  const id = gebruiker?.id;
  const naam = gebruiker?.naam;
  const adres = gebruiker?.email.toLowerCase();
  const isLeraar = gebruiker?.rol === "leraar";
  return {
    /** Nog niet bekend wie er kijkt: dan wacht elke vraag. */
    wacht: status === "laden",
    kijker: naam ? { id, naam, adres } : null,
    adres,
    wie: id ?? "niemand",
    isLeraar,
  };
}

/**
 * Het overzicht van het materiaal dat de aangemelde leraar mag zien, plus zijn eigen mappen
 * en de mappen van de organisatie. Wacht tot de aanmelding bekend is, anders zou een leraar
 * eerst een lege bibliotheek zien. Wie geen leraar is, krijgt geen overzicht: een cursist
 * opent materiaal met een code.
 */
export function useMateriaal() {
  const { wacht, kijker, wie, isLeraar, adres } = useKijker();
  const { isAan } = useInstellingen();

  const overzicht = useGegevens<OefeningKort[]>(wacht ? null : `overzicht:${wie}`, () =>
    isLeraar ? opslag.zichtbareOefeningen(kijker) : Promise.resolve([])
  );
  const groepen = useGegevens<Vakgroep[]>(wacht ? null : `vakgroepen:${isLeraar ? wie : "niemand"}`, () =>
    isLeraar && adres ? opslag.vakgroepen(adres) : Promise.resolve([])
  );
  const eigen = useGegevens<Lesmap[]>(wacht ? null : `mappen:${wie}`, () => opslag.eigenMappen(kijker));
  // Cursisten mogen de lijst niet opvragen; zij krijgen een map via haar code.
  const organisatie = useGegevens<Lesmap[]>(wacht ? null : `orgmappen:${isLeraar ? wie : "niemand"}`, () =>
    isLeraar ? opslag.organisatieMappen() : Promise.resolve([])
  );

  const oefeningen = overzicht.data ?? GEEN;
  // Werkvormen die de beheerder uitzette, blijven bewaard maar verschijnen nergens.
  const zichtbaar = useMemo(() => oefeningen.filter((ex) => isAan(ex.type)), [oefeningen, isAan]);
  const { vernieuw: vernieuwOverzicht } = overzicht;
  const { vernieuw: vernieuwEigen } = eigen;
  const { vernieuw: vernieuwOrganisatie } = organisatie;
  const vernieuw = useCallback(
    () => Promise.all([vernieuwOverzicht(), vernieuwEigen(), vernieuwOrganisatie()]).then(() => {}),
    [vernieuwOverzicht, vernieuwEigen, vernieuwOrganisatie]
  );

  return {
    oefeningen: zichtbaar,
    mappen: eigen.data ?? GEEN,
    orgMappen: organisatie.data ?? GEEN,
    /** De vakgroepen waar deze leraar in zit. Lukt het ophalen niet, dan zijn er geen. */
    vakgroepen: groepen.data ?? (GEEN as Vakgroep[]),
    setVakgroepen: groepen.zet,
    laden: overzicht.laden || eigen.laden || organisatie.laden,
    fout: overzicht.fout || eigen.fout || organisatie.fout ? LAADFOUT : null,
    vernieuw,
    setOefeningen: overzicht.zet,
    setMappen: eigen.zet,
    setOrgMappen: organisatie.zet,
  };
}

/**
 * Het eigen materiaal van de aangemelde leraar, met de inhoud erbij. Zwaarder dan het
 * overzicht: alleen voor wie echt in de vragen moet kunnen, zoals opfrissen.
 */
export function useEigenOefeningen() {
  const { wacht, kijker, wie, isLeraar } = useKijker();
  const { isAan } = useInstellingen();
  const eigen = useGegevens<Exercise[]>(wacht ? null : `eigen:${wie}`, () =>
    isLeraar ? opslag.eigenOefeningen(kijker) : Promise.resolve([])
  );
  const oefeningen = eigen.data ?? GEEN;
  return {
    oefeningen: useMemo(() => oefeningen.filter((ex) => isAan(ex.type)), [oefeningen, isAan]),
    laden: eigen.laden,
    fout: eigen.fout ? LAADFOUT : null,
  };
}

/**
 * De herhaalplanning van de aangemelde persoon. Leeg voor wie niet aangemeld is: zonder
 * account is er niets om aan vast te knopen, en oefenen blijft ook dan gewoon werken.
 */
export function useHerhalingen() {
  const { wacht, kijker, wie } = useKijker();
  const id = kijker?.id;
  const planning = useGegevens<Herhaling[]>(wacht ? null : `herhalingen:${wie}`, () =>
    id ? opslag.herhalingen(id) : Promise.resolve([])
  );
  // Lukt het ophalen niet, dan is er gewoon niets te herhalen; oefenen gaat door.
  return { herhalingen: planning.data ?? GEEN, laden: planning.laden, vernieuw: planning.vernieuw };
}

/**
 * "Mijn oefeningen" van de aangemelde cursist: wat hij opende en de mappen die hij volgt.
 * Leeg voor een leraar, voor wie niet aangemeld is, en zolang de beheerder het uit laat.
 */
export function useMijnOefeningen() {
  const { wacht, kijker, wie, isLeraar } = useKijker();
  const { isAan, geladen } = useInstellingen();
  const id = kijker?.id;
  const aan = !!id && !isLeraar && isAan("mijnoefeningen");
  const wachtNog = wacht || !geladen;
  const plank = useGegevens<PlankItem[]>(wachtNog ? null : `plank:${aan ? wie : "niemand"}`, () =>
    aan ? opslag.plank(id) : Promise.resolve([])
  );
  const gevolgd = useGegevens<GevolgdeMap[]>(wachtNog ? null : `gevolgd:${aan ? wie : "niemand"}`, () =>
    aan ? opslag.gevolgdeMappen(id) : Promise.resolve([])
  );
  // Eigen lijsten: alleen als de beheerder ook "Zelf maken" aan liet.
  const zelfMaken = aan && isAan("zelfmaken");
  const lijsten = useGegevens<EigenLijst[]>(wachtNog ? null : `lijsten:${zelfMaken ? wie : "niemand"}`, () =>
    zelfMaken ? opslag.eigenLijsten(id) : Promise.resolve([])
  );
  return {
    /** Mag deze persoon eigen lijsten maken? */
    zelfMaken,
    lijsten: lijsten.data ?? (GEEN as EigenLijst[]),
    setLijsten: lijsten.zet,
    /** Mag deze persoon Mijn oefeningen gebruiken? */
    aan,
    plank: plank.data ?? (GEEN as PlankItem[]),
    gevolgd: gevolgd.data ?? (GEEN as GevolgdeMap[]),
    laden: plank.laden || gevolgd.laden || lijsten.laden,
    fout: plank.fout || gevolgd.fout || lijsten.fout ? LAADFOUT : null,
    setPlank: plank.zet,
    setGevolgd: gevolgd.zet,
  };
}

/** Eén oefening op haar id: undefined zolang ze laadt, null als ze niet bestaat. */
export function useOefening(id: string) {
  return useGegevens<Exercise | null>(`oefening:${id}`, () => opslag.oefening(id));
}

/**
 * Eén eigen lijst van de aangemelde cursist: undefined zolang ze laadt, null als ze niet
 * bestaat of als eigen lijsten voor deze persoon niet aan staan.
 */
export function useEigenLijst(id: string) {
  const { wacht, kijker, wie, isLeraar } = useKijker();
  const { isAan, geladen } = useInstellingen();
  const gebruikerId = kijker?.id;
  const aan = !!gebruikerId && !isLeraar && isAan("zelfmaken");
  return useGegevens<EigenLijst | null>(wacht || !geladen ? null : `lijst:${aan ? wie : "niemand"}:${id}`, () =>
    aan ? opslag.eigenLijst(gebruikerId, id) : Promise.resolve(null)
  );
}
