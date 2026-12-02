"use client";

import { useCallback, useMemo } from "react";
import type { EigenKlaslijst } from "@/lib/types";
import { useEigenBewaard } from "@/lib/eigenBewaard";

/*
 * Eén klaslijst voor de klastools, met wie er vandaag is.
 *
 * Een leraar typt zijn groep één keer in en gebruikt ze in de naamkiezer én de
 * groepenmaker. Wie afwezig is, klik je weg: die krijgt geen beurt en komt niet in een
 * groep. Afwezigen blijven in de lijst staan, want volgende les zijn ze er weer.
 *
 * De lijst hangt aan het account van de leraar, zodat hij ze thuis kan klaarzetten en in de
 * klas terugvindt (zie eigenBewaard.ts). Alleen hijzelf kan ze lezen; voornamen volstaan.
 * Wie niet aangemeld is, houdt de lijst in de browser.
 */

const OPSLAG = "openelab_klaslijst";

export const VOORBEELDLIJST =
  "Jan, An, Mohammed, Sophie, Lucas, Fatma, David, Marie, Karim, Emma, Thomas, Sarah, Youssef, Lisa, Kevin";

/** Zoveel tekens bewaart de databank van één lijst. */
export const MAX_KLASLIJST = 5000;

const BEGIN: EigenKlaslijst = { tekst: VOORBEELDLIJST, afwezig: [] };

/** Namen uit de invoer: gescheiden door komma of nieuwe regel, zonder dubbels. */
export function leesNamen(tekst: string): string[] {
  const namen = tekst
    .split(/[\n,]/)
    .map((n) => n.trim())
    .filter(Boolean);
  return [...new Set(namen)];
}

export interface Klaslijst {
  /** De ruwe invoer, zoals de leraar ze typte. */
  tekst: string;
  zetTekst: (tekst: string) => void;
  /** Alle namen, aanwezig en afwezig. */
  namen: string[];
  /** Wie vandaag niet meedoet. */
  afwezig: string[];
  /** Wie wel meedoet: hieruit kiest de naamkiezer en maakt de groepenmaker groepen. */
  aanwezig: string[];
  isAfwezig: (naam: string) => boolean;
  wissel: (naam: string) => void;
  iedereenAanwezig: () => void;
  /** Klaar met laden uit de browseropslag; tot dan tonen we de lijst nog niet. */
  geladen: boolean;
  /** Hangt de lijst aan het account van de leraar, of zit ze alleen in deze browser? */
  opAccount: boolean;
}

export function useKlaslijst(): Klaslijst {
  // Wat je vorige les intypte, staat er nog. Afwezigheden ook: een les duurt zelden één dag.
  const bewaard = useEigenBewaard<EigenKlaslijst>("klaslijst", OPSLAG, BEGIN);
  const { zet, geladen, opAccount } = bewaard;
  const tekst = typeof bewaard.waarde.tekst === "string" ? bewaard.waarde.tekst : "";
  const afwezig = useMemo(
    () => (Array.isArray(bewaard.waarde.afwezig) ? bewaard.waarde.afwezig.filter((n) => typeof n === "string") : []),
    [bewaard.waarde.afwezig]
  );

  const bewaar = useCallback(
    (nieuweTekst: string, nieuwAfwezig: string[]) => zet({ tekst: nieuweTekst, afwezig: nieuwAfwezig }),
    [zet]
  );

  const namen = leesNamen(tekst);

  // Namen die uit de lijst verdwenen, hoeven niet afwezig te blijven.
  const afwezigInLijst = afwezig.filter((n) => namen.includes(n));

  const zetTekst = useCallback(
    (ruw: string) => {
      const nieuw = ruw.slice(0, MAX_KLASLIJST);
      const overblijvend = afwezig.filter((n) => leesNamen(nieuw).includes(n));
      bewaar(nieuw, overblijvend);
    },
    [afwezig, bewaar]
  );

  const wissel = useCallback(
    (naam: string) => {
      const nieuw = afwezig.includes(naam)
        ? afwezig.filter((n) => n !== naam)
        : [...afwezig, naam];
      bewaar(tekst, nieuw);
    },
    [afwezig, tekst, bewaar]
  );

  const iedereenAanwezig = useCallback(() => {
    bewaar(tekst, []);
  }, [tekst, bewaar]);

  return {
    tekst,
    zetTekst,
    namen,
    afwezig: afwezigInLijst,
    aanwezig: namen.filter((n) => !afwezigInLijst.includes(n)),
    isAfwezig: (naam: string) => afwezigInLijst.includes(naam),
    wissel,
    iedereenAanwezig,
    geladen,
    opAccount,
  };
}
