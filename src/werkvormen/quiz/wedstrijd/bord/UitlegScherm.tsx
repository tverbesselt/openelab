"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { type WedstrijdVraag, juisteTekstVan } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { Opmaak } from "@/werkvormen/gedeeld/Opmaak";

import { OptieRaster } from "@/werkvormen/quiz/wedstrijd/bord/VraagScherm";

export function UitlegScherm({
  vraag,
  verdeling,
  binnen,
  gegeven,
}: {
  vraag: WedstrijdVraag;
  verdeling: number[];
  binnen: number;
  gegeven?: { tekst: string; aantal: number; juist: boolean }[];
}) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-xl sm:text-3xl font-extrabold leading-tight text-center">
        <Opmaak tekst={vraag.bron.question} />
      </h1>
      {vraag.bron.type === "typ" ? (
        <GetypteAntwoorden vraag={vraag} gegeven={gegeven ?? []} />
      ) : vraag.bron.type === "volgorde" ? (
        <JuisteVolgorde vraag={vraag} verdeling={verdeling} binnen={binnen} />
      ) : (
        <OptieRaster
          opties={vraag.opties}
          media={vraag.optieMedia}
          juist={vraag.juist}
          verdeling={verdeling}
          totaal={binnen}
        />
      )}
      {vraag.bron.explanation && (
        <div className="bg-white text-merk-900 rounded-2xl p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-merk-700 mb-1">Waarom</p>
          <p className="text-base sm:text-lg leading-relaxed">
            <Opmaak tekst={vraag.bron.explanation} />
          </p>
        </div>
      )}
    </div>
  );
}

/** Bij een volgorde-vraag: de juiste volgorde, en per deel hoeveel toestellen het goed plaatsten. */
export function JuisteVolgorde({
  vraag,
  verdeling,
  binnen,
}: {
  vraag: WedstrijdVraag;
  verdeling: number[];
  binnen: number;
}) {
  return (
    <div className="space-y-3">
      <ol className="flex flex-wrap justify-center gap-3">
        {vraag.juist.map((optie, plek) => (
          <li key={plek} className="px-4 py-3 rounded-2xl bg-emerald-600 text-lg sm:text-2xl font-bold flex items-center gap-2">
            <span className="text-sm font-black text-white/70">{plek + 1}</span>
            {vraag.opties[optie]}
            {binnen > 0 && (
              <span className="font-mono text-sm text-white/80" title="op de juiste plaats">
                {verdeling[optie] ?? 0}/{binnen}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Bij een typvraag: het juiste antwoord groot, daaronder wat de klas typte. */
export function GetypteAntwoorden({
  vraag,
  gegeven,
}: {
  vraag: WedstrijdVraag;
  gegeven: { tekst: string; aantal: number; juist: boolean }[];
}) {
  const juist = juisteTekstVan(vraag);
  const andere = (vraag.bron.antwoorden ?? []).slice(1);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-emerald-600 text-white p-5 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-white/80 mb-1">Het juiste antwoord</p>
        <p className="text-2xl sm:text-4xl font-extrabold break-words">{juist}</p>
        {andere.length > 0 && (
          <p className="text-sm text-white/80 mt-2">Ook goed: {andere.join(", ")}</p>
        )}
      </div>

      {gegeven.length > 0 && (
        <div>
          <p className="text-sm font-bold text-white/70 mb-2">Wat de klas typte</p>
          <ul className="flex flex-wrap gap-2">
            {gegeven.map((g) => (
              <li
                key={g.tekst}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-bold ${
                  g.juist ? "bg-emerald-500/30 text-emerald-100" : "bg-white/10 text-white/80"
                }`}
              >
                {g.juist && <CheckCircle2 className="w-4 h-4" />}
                <span className="break-words">{g.tekst}</span>
                {g.aantal > 1 && <span className="font-mono text-white/60">{g.aantal}×</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
