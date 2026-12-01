"use client";

import React from "react";
import { opslag } from "@/lib/opslag";
import { WedstrijdAntwoord, WedstrijdSpeler, WedstrijdToestand } from "@/lib/types";
import { willekeurigeBijnaam } from "@/werkvormen/quiz/wedstrijd/spelregels";


/** In demomodus: deelnemers en antwoorden nabootsen zonder tweede toestel. */
export function DemoSpelers({
  code,
  quiz,
  spelers,
  antwoorden,
}: {
  code: string;
  quiz: WedstrijdToestand;
  spelers: WedstrijdSpeler[];
  antwoorden: WedstrijdAntwoord[];
}) {
  const voegToe = () => {
    const apparaat = `demo-${Math.random().toString(36).slice(2, 8)}`;
    const teams = quiz.instellingen.teams;
    opslag
      .meldSpeler(code, {
        apparaat,
        bijnaam: willekeurigeBijnaam(spelers.map((s) => s.bijnaam)),
        op: new Date().toISOString(),
        ...(teams > 0 ? { team: Math.floor(Math.random() * teams) } : {}),
      })
      .catch(() => {});
  };

  const laatAntwoorden = () => {
    const aantal = quiz.vraag?.opties.length ?? 0;
    const typen = quiz.vraag?.typen;
    if (quiz.vraag?.dia) return;
    const ordenen = quiz.vraag?.volgorde;
    for (const s of spelers) {
      if (!s.apparaat.startsWith("demo-") || antwoorden.some((a) => a.apparaat === s.apparaat)) continue;
      opslag
        .stuurWedstrijdAntwoord(code, {
          apparaat: s.apparaat,
          vraagNr: quiz.vraagNr,
          ...(typen
            ? { tekst: ["iets", "een gok", "geen idee"][Math.floor(Math.random() * 3)] }
            : ordenen
              ? { keuze: [...Array(aantal).keys()].sort(() => Math.random() - 0.5) }
              : { keuze: [Math.floor(Math.random() * aantal)] }),
          op: new Date().toISOString(),
        })
        .catch(() => {});
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
      <span className="text-xs font-bold text-slate-500 block">Demo: simuleer deelnemers</span>
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={voegToe} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-merk-50 text-slate-700 font-semibold text-xs">
          + deelnemer
        </button>
        {quiz.fase === "vraag" && (
          <button onClick={laatAntwoorden} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-merk-50 text-slate-700 font-semibold text-xs">
            Laat de demodeelnemers antwoorden
          </button>
        )}
      </div>
    </div>
  );
}
