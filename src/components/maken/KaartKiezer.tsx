"use client";

import React from "react";
import type { DidacticConfig } from "@/lib/types";

/** De twee keuzes van de leraar bij flashcards: welke kant eerst, en vanzelf voorlezen. */
export type KaartKeuzes = Pick<DidacticConfig, "betekenisEerst" | "spreekVanzelf">;

/** Alleen wat aan staat komt in de oefening: Firestore bewaart geen lege velden. */
export function kaartKeuzes(betekenisEerst: boolean, spreekVanzelf: boolean): KaartKeuzes {
  return {
    ...(betekenisEerst && { betekenisEerst: true }),
    ...(spreekVanzelf && { spreekVanzelf: true }),
  };
}

/**
 * Hoe starten de flashcards? De leraar kiest de richting en of de kaart vanzelf klinkt.
 * De cursist kan beide nog omzetten tijdens het oefenen.
 */
export function KaartKiezer({
  betekenisEerst,
  onBetekenisEerst,
  spreekVanzelf,
  onSpreekVanzelf,
}: {
  betekenisEerst: boolean;
  onBetekenisEerst: (aan: boolean) => void;
  spreekVanzelf: boolean;
  onSpreekVanzelf: (aan: boolean) => void;
}) {
  const richtingen = [
    {
      waarde: false,
      titel: "Eerst het begrip",
      uitleg: "De cursist ziet het begrip en bedenkt de betekenis. Bijvoorbeeld: maison, en dan het huis.",
    },
    {
      waarde: true,
      titel: "Eerst de betekenis",
      uitleg: "De cursist ziet de betekenis en bedenkt het begrip. Bijvoorbeeld: het huis, en dan maison.",
    },
  ];

  return (
    <fieldset className="space-y-3">
      <div>
        <legend className="block text-sm font-bold text-slate-800 mb-1">
          Hoe starten de flashcards?
        </legend>
        <span className="block text-xs text-slate-500 mb-2">
          Je hoeft je lijst niet om te draaien: elke kant klinkt in de juiste taal, in welke
          richting je ook oefent.
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {richtingen.map((r) => (
            <button
              key={r.titel}
              type="button"
              aria-pressed={betekenisEerst === r.waarde}
              onClick={() => onBetekenisEerst(r.waarde)}
              className={`text-left p-3 rounded-xl border transition-colors ${
                betekenisEerst === r.waarde
                  ? "bg-merk-50 border-merk-800 ring-1 ring-merk-800"
                  : "bg-white border-slate-200 hover:border-merk"
              }`}
            >
              <span className="block text-sm font-bold text-slate-900">{r.titel}</span>
              <span className="block text-xs text-slate-600 mt-0.5">{r.uitleg}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
        <input
          type="checkbox"
          checked={spreekVanzelf}
          onChange={(e) => onSpreekVanzelf(e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-merk-800"
        />
        <span>
          <span className="block text-sm font-bold text-slate-900">Lees elke kaart vanzelf voor</span>
          <span className="block text-xs text-slate-600 mt-0.5">
            De cursist hoort elke kant zodra ze verschijnt, zonder op het luidsprekertje te
            klikken. Hij kan dit zelf uitzetten.
          </span>
        </span>
      </label>
    </fieldset>
  );
}
