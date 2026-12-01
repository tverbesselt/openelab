"use client";

import React, { useState } from "react";
import { Rekensoort } from "@/lib/types";
import { REKENTYPES } from "@/werkvormen/rekenen/logica";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export function RekenenVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "rekenen");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [soort, setSoort] = useState<Rekensoort>(bestaand?.content.rekenopdracht.soort ?? "procent");
  const [aantal, setAantal] = useState(bestaand?.content.rekenopdracht.aantal ?? 10);

  const gekozen = REKENTYPES.find((t) => t.soort === soort) ?? REKENTYPES[0];

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    p.bewaar([
      {
        ...p.basis(),
        id: `reken-${Date.now()}`,
        title: titel.trim() || gekozen.label,
        description: `${gekozen.uitleg} Elke ronde nieuwe getallen.`,
        category: "practice",
        didacticGoal: "automate",
        type: "rekenen",
        tags: ["Rekenen", gekozen.label],
        content: { rekenopdracht: { soort, aantal } },
        didacticConfig: OEFEN_CONFIG,
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld
        label="Titel van je oefening"
        hint="Laat leeg om de naam van het rekentype te gebruiken."
      >
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder={`Bijvoorbeeld: ${gekozen.label} oefenen`}
          className={INVOER}
        />
      </Veld>

      <div>
        <span className="block text-sm font-bold text-slate-800 mb-1">Wat wil je oefenen?</span>
        <span className="block text-xs text-slate-500 mb-2">
          Open E-lab maakt de opgaven; jij typt geen enkele som.
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {REKENTYPES.map((type) => (
            <button
              key={type.soort}
              type="button"
              onClick={() => setSoort(type.soort)}
              aria-pressed={soort === type.soort}
              className={`text-left p-3 rounded-xl border transition-colors ${
                soort === type.soort
                  ? "bg-merk-50 border-merk"
                  : "bg-white border-slate-200 hover:border-merk"
              }`}
            >
              <span className="block text-sm font-bold text-slate-900">{type.label}</span>
              <span className="block text-xs text-slate-600 mt-0.5">{type.uitleg}</span>
            </button>
          ))}
        </div>
      </div>

      <Toelichting>
        Voorbeeld van een opgave: <strong>{gekozen.voorbeeld}</strong>. Maak ook een oefening
        met een verwant rekentype en zet ze samen in een map: door elkaar oefenen leert meer dan
        één type na elkaar.
      </Toelichting>

      <div>
        <span className="block text-sm font-bold text-slate-800 mb-2">Hoeveel opgaven per ronde?</span>
        <div className="flex gap-2">
          {[5, 10, 15, 20].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setAantal(n)}
              aria-pressed={aantal === n}
              className={`flex-1 py-3 rounded-xl border font-bold text-sm transition-colors ${
                aantal === n
                  ? "bg-merk-800 text-white border-merk-800"
                  : "bg-white text-slate-700 border-slate-200 hover:border-merk"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn rekenoefening")} />
    </form>
  );
}
