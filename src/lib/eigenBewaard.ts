"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { opslag } from "@/lib/opslag";
import type { EigenNaam } from "@/lib/opslag/types";
import { useAuth } from "@/lib/auth/AuthProvider";

/*
 * Wat een leraar voor zichzelf bewaart en op elk toestel terugvindt: zijn klaslijst en zijn
 * digibord.
 *
 * Thuis voorbereid, in de klas op een ander toestel geopend: dat werkte niet zolang dit
 * alleen in de browser stond. Nu hangt het aan het account van de leraar. De browser houdt
 * een eigen kopie bij, zodat het scherm meteen iets toont en ook zonder verbinding werkt;
 * de nieuwste versie wint, op welk toestel ze ook gemaakt is.
 *
 * Een klas-pc wordt gedeeld. De kopie in de browser onthoudt daarom van wie ze is: wie
 * zich daarna aanmeldt, krijgt ze niet te zien en ze gaat nooit naar zijn account.
 *
 * Wie niet als leraar aangemeld is, houdt alles in de browser, zoals vroeger.
 */

/** Zo lang wachten we na de laatste toets voor we wegschrijven. */
const WACHT_MS = 700;

interface Stand<T> {
  waarde: T;
  /** Van wanneer de waarde is. Leeg = nog nooit met een tijdstip bewaard. */
  bijgewerkt: string;
  /** Mag dit naar het account? Alleen wat deze leraar zelf bewaarde. */
  vanMij: boolean;
}

export interface EigenBewaard<T> {
  waarde: T;
  zet: (nieuw: T) => void;
  /** Klaar met laden uit de browser; tot dan staat de standaardwaarde er. */
  geladen: boolean;
  /** Hangt dit aan het account van de leraar, of zit het alleen in deze browser? */
  opAccount: boolean;
}

/**
 * `lokaleSleutel` is waar de browser zijn kopie bewaart. `standaard` is wat er staat zolang
 * de leraar niets bewaarde; die waarde gaat nooit vanzelf naar het account.
 */
export function useEigenBewaard<T extends object>(naam: EigenNaam, lokaleSleutel: string, standaard: T): EigenBewaard<T> {
  const { status, gebruiker, isLeraar } = useAuth();
  const uid = isLeraar ? gebruiker?.id : undefined;
  const wachtOpAanmelding = status === "laden";

  const [waarde, setWaarde] = useState<T>(standaard);
  const [geladen, setGeladen] = useState(false);
  const stand = useRef<Stand<T>>({ waarde: standaard, bijgewerkt: "", vanMij: false });
  const wachter = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uidNu = useRef(uid);
  uidNu.current = uid;
  const standaardNu = useRef(standaard);

  const naarBrowser = useCallback(
    (nieuw: T, bijgewerkt: string) => {
      try {
        const van = uidNu.current;
        localStorage.setItem(lokaleSleutel, JSON.stringify({ ...nieuw, bijgewerkt, ...(van && { van }) }));
      } catch {
        // Niet erg; het werkt ook zonder onthouden.
      }
    },
    [lokaleSleutel]
  );

  /** Schrijft weg naar het account van `wie`: altijd de leraar van wie de waarde is. */
  const naarAccount = useCallback(
    (wie: string | undefined) => {
      wachter.current = null;
      if (!wie || !stand.current.vanMij) return;
      opslag
        .bewaarEigen(wie, naam, { ...stand.current.waarde, bijgewerkt: stand.current.bijgewerkt })
        .catch(() => {
          // De browser heeft het nog; bij de volgende wijziging proberen we opnieuw.
        });
    },
    [naam]
  );

  useEffect(() => {
    if (wachtOpAanmelding) return;

    // Eerst wat de browser nog heeft: dat staat er meteen.
    let begin: Stand<T> = { waarde: standaardNu.current, bijgewerkt: "", vanMij: false };
    try {
      const bewaard = localStorage.getItem(lokaleSleutel);
      if (bewaard) {
        const { bijgewerkt, van, ...rest } = JSON.parse(bewaard) as Partial<T> & { bijgewerkt?: string; van?: string };
        // Een kopie zonder naam erop komt van voor het account erbij kwam: die tonen we, maar
        // ze gaat pas naar het account als de leraar ze zelf aanpast.
        if (!van || van === uid) {
          begin = {
            waarde: { ...standaardNu.current, ...rest } as T,
            bijgewerkt: typeof bijgewerkt === "string" ? bijgewerkt : "",
            vanMij: !!van && van === uid,
          };
        }
      }
    } catch {
      // Geen opslag of onleesbare inhoud: dan begin je met de standaardwaarde.
    }
    stand.current = begin;
    setWaarde(begin.waarde);
    setGeladen(true);

    if (!uid) return;
    // Dan wat aan het account hangt, en wat er op een ander toestel verandert.
    const stop = opslag.volgEigen<T>(uid, naam, (document) => {
      if (!document) {
        // Nog niets op het account: wat deze leraar hier bewaarde, gaat er één keer naartoe.
        if (stand.current.vanMij && !wachter.current) naarAccount(uid);
        return;
      }
      const { bijgewerkt, ...rest } = document;
      if (bijgewerkt > stand.current.bijgewerkt || !stand.current.vanMij) {
        const nieuw = { ...standaardNu.current, ...rest } as T;
        stand.current = { waarde: nieuw, bijgewerkt, vanMij: true };
        setWaarde(nieuw);
        naarBrowser(nieuw, bijgewerkt);
      } else if (bijgewerkt < stand.current.bijgewerkt && !wachter.current) {
        // Deze browser heeft iets nieuwers, bijvoorbeeld van toen er geen verbinding was.
        naarAccount(uid);
      }
    });
    return () => {
      stop();
      // Wat nog op wegschrijven wachtte, gaat nu meteen mee.
      if (wachter.current) {
        clearTimeout(wachter.current);
        naarAccount(uid);
      }
    };
  }, [wachtOpAanmelding, uid, naam, lokaleSleutel, naarAccount, naarBrowser]);

  const zet = useCallback(
    (nieuw: T) => {
      const bijgewerkt = new Date().toISOString();
      stand.current = { waarde: nieuw, bijgewerkt, vanMij: !!uidNu.current };
      setWaarde(nieuw);
      naarBrowser(nieuw, bijgewerkt);
      const wie = uidNu.current;
      if (!wie) return;
      // Niet bij elke toets naar de databank: pas als het typen even stilvalt.
      if (wachter.current) clearTimeout(wachter.current);
      wachter.current = setTimeout(() => naarAccount(wie), WACHT_MS);
    },
    [naarAccount, naarBrowser]
  );

  return { waarde, zet, geladen, opAccount: !!uid };
}
