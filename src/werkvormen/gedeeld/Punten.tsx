"use client";

import React, { createContext, useContext } from "react";
import { Award, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import type { Puntenkeuze } from "@/lib/types";
import { omgerekend, toonScore } from "@/lib/punten";

/*
 * Op punten, in de speler. De oefenpagina zet een PuntenAanbieder rond de speler; de speler
 * meldt na elke volledige ronde hoeveel items juist waren (meld) en toont op zijn eindscherm
 * een PuntenRegel. Buiten de oefenpagina (herhalen, opfrissen) is er geen aanbieder: dan
 * doet meld niets en zegt de regel dat de oefening niet meetelt.
 *
 * Een ronde met alleen de foute items opnieuw is geen poging: die meldt de speler niet.
 */

/** Hoe het doorgeven aan Moodle loopt. */
export type Doorgeven =
  | { staat: "geen" }
  | { staat: "bezig" }
  | { staat: "doorgegeven" }
  /** Moodle had al een cijfer dat blijft staan: de eerste poging, of een betere. */
  | { staat: "behouden"; poging: Puntenkeuze["poging"]; deel: number | null }
  | { staat: "fout"; melding: string };

export interface PuntenWaarde {
  /** Staat deze oefening op punten? */
  keuze: Puntenkeuze | null;
  /** De score van de laatste volledige ronde. */
  score: { juist: number; totaal: number } | null;
  /** Opende de cursist dit vanuit Moodle, met een cijferkolom? */
  moodle: boolean;
  doorgeven: Doorgeven;
  /** Een volledige ronde is af. */
  meld: (juist: number, totaal: number) => void;
}

const PuntenContext = createContext<PuntenWaarde>({
  keuze: null,
  score: null,
  moodle: false,
  doorgeven: { staat: "geen" },
  meld: () => {},
});

export const PuntenAanbieder = PuntenContext.Provider;

export function usePunten(): PuntenWaarde {
  return useContext(PuntenContext);
}

/**
 * Op het eindscherm van een speler: de score op punten en of ze in Moodle staat. Staat de
 * oefening niet op punten, dan de zin `zonder`, zoals vroeger.
 */
export function PuntenRegel({ zonder, uitleg }: { zonder?: string; uitleg?: string }) {
  const { keuze, score, moodle, doorgeven } = usePunten();
  if (!keuze) return zonder ? <p className="text-sm text-slate-600 mb-6">{zonder}</p> : null;

  return (
    <div className="mb-6 rounded-xl border border-merk/40 bg-merk-50 p-4 text-left" role="status">
      <p className="flex items-center gap-2 text-sm font-bold text-merk-900">
        <Award className="w-4 h-4 shrink-0" aria-hidden />
        {score ? (
          <span>
            Je score: {toonScore(omgerekend(score.juist, score.totaal, keuze.op))} op {keuze.op}
          </span>
        ) : (
          <span>Deze oefening staat op {keuze.op} punten</span>
        )}
      </p>
      <p className="text-xs text-slate-700 mt-1">
        {keuze.poging === "eerste"
          ? "Alleen je eerste volledige poging telt. Daarna mag je vrij verder oefenen."
          : "Je beste volledige poging telt. Opnieuw proberen kan je cijfer alleen verhogen."}
        {uitleg && ` ${uitleg}`}
      </p>
      {moodle && <MoodleStaat doorgeven={doorgeven} op={keuze.op} />}
    </div>
  );
}

function MoodleStaat({ doorgeven, op }: { doorgeven: Doorgeven; op: number }) {
  const regel = "mt-2 flex items-start gap-1.5 text-xs";
  switch (doorgeven.staat) {
    case "bezig":
      return (
        <p className={`${regel} text-slate-700`}>
          <Loader2 className="w-3.5 h-3.5 shrink-0 mt-px animate-spin" aria-hidden />
          <span>Je score gaat naar Moodle ...</span>
        </p>
      );
    case "doorgegeven":
      return (
        <p className={`${regel} text-emerald-800`}>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
          <span>Deze score staat nu in het cijferboek van Moodle.</span>
        </p>
      );
    case "behouden":
      return (
        <p className={`${regel} text-slate-700`}>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
          <span>
            {doorgeven.poging === "eerste"
              ? "In Moodle blijft de score van je eerste poging staan"
              : "In Moodle blijft je eerdere, betere score staan"}
            {doorgeven.deel !== null
              ? `: ${toonScore(Math.round(doorgeven.deel * op * 10) / 10)} op ${op}.`
              : "."}
          </span>
        </p>
      );
    case "fout":
      return (
        <p className={`${regel} text-rose-800`}>
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
          <span>{doorgeven.melding}</span>
        </p>
      );
    default:
      return null;
  }
}
