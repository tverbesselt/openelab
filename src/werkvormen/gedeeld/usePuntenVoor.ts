"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Exercise } from "@/lib/types";
import { puntenVan } from "@/werkvormen/register";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { cijferSleutel } from "@/lib/lti/keuze";
import { moetDoorgeven } from "@/lib/punten";
import type { Doorgeven, PuntenWaarde } from "./Punten";

/*
 * Op punten, voor de oefenpagina: welke score telt, en geeft die door aan Moodle als de
 * cursist via een Moodle-activiteit met een cijferkolom binnenkwam. /lti/start legde daarvoor
 * een ondertekend cijferticket in sessionStorage, per oefening.
 *
 * Niets hiervan wordt in Open E-lab bewaard: de score leeft in dit tabblad en in Moodle.
 */

type Score = { juist: number; totaal: number };

export function usePuntenVoor(oefening: Exercise | null | undefined, aan: boolean): PuntenWaarde {
  const keuze = useMemo(() => (aan && oefening ? puntenVan(oefening) : null), [aan, oefening]);
  const oefeningId = oefening?.id;

  const [ticket, setTicket] = useState<string | null>(null);
  useEffect(() => {
    if (!oefeningId) return;
    try {
      setTicket(sessionStorage.getItem(cijferSleutel(oefeningId)));
    } catch {
      // Geen sessionStorage (privévenster op sommige toestellen): dan geen Moodle.
    }
  }, [oefeningId]);

  const [score, setScore] = useState<Score | null>(null);
  const [doorgeven, setDoorgeven] = useState<Doorgeven>({ staat: "geen" });
  // Wat er in Moodle staat (deel van het maximum), zodra we het weten. Zo vragen we niet
  // nodeloos opnieuw wat er toch niet verandert.
  const inMoodle = useRef<number | null | undefined>(undefined);

  const stuur = useCallback(
    async (nieuw: Score) => {
      if (!ticket || !keuze) return;
      setDoorgeven({ staat: "bezig" });
      try {
        const idToken = await getFirebaseAuth().currentUser?.getIdToken();
        const antwoord = await fetch("/api/lti/score", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken ?? ""}` },
          body: JSON.stringify({ ticket, juist: nieuw.juist, totaal: nieuw.totaal }),
        });
        const data = (await antwoord.json().catch(() => ({}))) as {
          staat?: "doorgegeven" | "behouden";
          vorige?: number | null;
          fout?: string;
        };
        if (!antwoord.ok || !data.staat) {
          throw new Error(data.fout ?? "Je score kon niet naar Moodle. Probeer de oefening straks opnieuw.");
        }
        if (data.staat === "doorgegeven") {
          inMoodle.current = nieuw.juist / nieuw.totaal;
          setDoorgeven({ staat: "doorgegeven" });
        } else {
          const vorige = typeof data.vorige === "number" ? data.vorige : null;
          inMoodle.current = vorige;
          setDoorgeven({ staat: "behouden", poging: keuze.poging, deel: vorige });
        }
      } catch (e) {
        setDoorgeven({
          staat: "fout",
          melding: e instanceof Error ? e.message : "Je score kon niet naar Moodle.",
        });
      }
    },
    [ticket, keuze]
  );

  const meld = useCallback(
    (juist: number, totaal: number) => {
      if (!keuze || totaal <= 0) return;
      const nieuw = { juist, totaal };
      setScore(nieuw);
      const al = inMoodle.current;
      if (typeof al === "number" && !moetDoorgeven(keuze.poging, nieuw, al)) {
        // Moodle heeft al wat telt: niet opnieuw vragen, alleen de melding bijwerken.
        setDoorgeven({ staat: "behouden", poging: keuze.poging, deel: al });
        return;
      }
      void stuur(nieuw);
    },
    [keuze, stuur]
  );

  return { keuze, score, moodle: !!ticket && !!keuze, doorgeven, meld };
}
