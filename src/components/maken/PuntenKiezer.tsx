"use client";

import React, { useId, useState } from "react";
import type { Puntenkeuze } from "@/lib/types";
import { MAX_TOTAAL, STANDAARD_PUNTEN, VASTE_TOTALEN } from "@/lib/punten";

/**
 * Op punten of niet. Standaard niet: Open E-lab is er om te oefenen. Wie het aanzet, kiest op
 * hoeveel en welke poging telt. Via Moodle gaat de score naar het cijferboek.
 */
export function PuntenKiezer({
  waarde,
  onWijzig,
  opmerking,
}: {
  waarde: Puntenkeuze | null;
  onWijzig: (nieuw: Puntenkeuze | null) => void;
  /** Een extra zin, bv. bij een begrippenlijst: de flashcards blijven zonder punten. */
  opmerking?: string;
}) {
  const id = useId();
  // Een eigen totaal mag even leeg of ongeldig zijn terwijl de leraar typt.
  const [eigen, setEigen] = useState(
    waarde && !(VASTE_TOTALEN as readonly number[]).includes(waarde.op) ? String(waarde.op) : ""
  );
  const aan = waarde !== null;
  const keuze = waarde ?? STANDAARD_PUNTEN;
  const zet = (stuk: Partial<Puntenkeuze>) => onWijzig({ ...keuze, ...stuk });

  const knop = (actief: boolean) =>
    `px-3 py-2 rounded-xl border text-sm font-bold transition-colors ${
      actief
        ? "bg-merk-50 border-merk-800 ring-1 ring-merk-800 text-slate-900"
        : "bg-white border-slate-200 hover:border-merk text-slate-700"
    }`;

  return (
    <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 space-y-3">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={aan}
          onChange={(e) => onWijzig(e.target.checked ? keuze : null)}
          className="mt-1 w-4 h-4 accent-merk-800"
        />
        <span>
          <span className="block text-sm font-bold text-slate-800">Op punten</span>
          <span className="block text-xs text-slate-600">
            Open E-lab verbetert zelf en zet de score om naar jouw totaal. Plaats je de oefening
            als activiteit in Moodle, dan komt de score in het cijferboek. Open E-lab bewaart zelf
            geen punten op naam.
            {opmerking && ` ${opmerking}`}
          </span>
        </span>
      </label>

      {aan && (
        <div className="space-y-3 pl-7">
          <fieldset>
            <legend className="block text-sm font-bold text-slate-800 mb-1">Op hoeveel?</legend>
            <div className="flex flex-wrap items-center gap-2">
              {VASTE_TOTALEN.map((op) => (
                <button
                  key={op}
                  type="button"
                  aria-pressed={keuze.op === op && !eigen}
                  onClick={() => {
                    setEigen("");
                    zet({ op });
                  }}
                  className={knop(keuze.op === op && !eigen)}
                >
                  op {op}
                </button>
              ))}
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <span>of op</span>
                <input
                  id={`${id}-eigen`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_TOTAAL}
                  value={eigen}
                  placeholder="…"
                  onChange={(e) => {
                    setEigen(e.target.value);
                    const op = Math.round(Number(e.target.value));
                    if (op >= 1 && op <= MAX_TOTAAL) zet({ op });
                  }}
                  className="w-20 p-2 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
                />
              </label>
            </div>
            <span className="block text-xs text-slate-500 mt-1">
              Elke vraag of elk item weegt even zwaar.
            </span>
          </fieldset>

          <fieldset>
            <legend className="block text-sm font-bold text-slate-800 mb-1">
              Welke poging telt?
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    waarde: "eerste",
                    titel: "De eerste poging",
                    uitleg: "Daarna mag de cursist vrij verder oefenen; het cijfer blijft.",
                  },
                  {
                    waarde: "beste",
                    titel: "De beste poging",
                    uitleg: "Opnieuw proberen loont: het cijfer kan alleen stijgen.",
                  },
                ] as const
              ).map((k) => (
                <button
                  key={k.waarde}
                  type="button"
                  aria-pressed={keuze.poging === k.waarde}
                  onClick={() => zet({ poging: k.waarde })}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    keuze.poging === k.waarde
                      ? "bg-merk-50 border-merk-800 ring-1 ring-merk-800"
                      : "bg-white border-slate-200 hover:border-merk"
                  }`}
                >
                  <span className="block text-sm font-bold text-slate-900">{k.titel}</span>
                  <span className="block text-xs text-slate-600 mt-0.5">{k.uitleg}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
}
