"use client";

import React from "react";
import { CheckCircle2, Users } from "lucide-react";
import { QuizMedia } from "@/lib/types";
import { type WedstrijdVraag, puntenFactor, stijlVoor } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { OptieBronnen, VraagMedia } from "@/werkvormen/gedeeld/VraagMedia";
import { Opmaak } from "@/werkvormen/gedeeld/Opmaak";
import { Vorm, VORM_NAAM } from "@/werkvormen/quiz/wedstrijd/Vorm";


export function VraagScherm({
  nr,
  totaal,
  vraag,
  resterend,
  binnen,
  spelers,
  code,
}: {
  nr: number;
  totaal: number;
  vraag: WedstrijdVraag;
  resterend: number | null;
  binnen: number;
  spelers: number;
  code: string;
}) {
  const bijna = resterend !== null && resterend <= 5;
  if (vraag.bron.type === "dia") return <DiaScherm vraag={vraag} nr={nr} totaal={totaal} />;
  const factor = puntenFactor(vraag.bron);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 text-sm font-bold text-white/80">
        <span className="flex items-center gap-2">
          Vraag {nr + 1} van {totaal}
          {factor !== 1 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-merk-900 text-xs font-black">
              {factor === 2 ? "Dubbele punten" : "Geen punten"}
            </span>
          )}
        </span>
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            {binnen} van {spelers} antwoordden
          </span>
          {resterend !== null && (
            <span
              className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl font-black tabular-nums ${
                bijna ? "bg-amber-400 text-merk-900" : "bg-white/15 text-white"
              }`}
              aria-label={`Nog ${resterend} seconden`}
            >
              {resterend}
            </span>
          )}
        </span>
      </div>

      {vraag.bron.media && (
        <div className="bg-white/5 rounded-2xl p-2">
          <VraagMedia media={vraag.bron.media} groot />
        </div>
      )}

      <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight text-center">
          <Opmaak tekst={vraag.bron.question} />
        </h1>
      {vraag.bron.type === "multiple_response" && (
        <p className="text-center text-sm font-bold text-white/70 -mt-3">Meerdere antwoorden zijn juist</p>
      )}

      {vraag.bron.type === "typ" ? (
        <p className="text-center text-lg sm:text-2xl font-bold text-white/80">
          Typ je antwoord op je toestel.
        </p>
      ) : vraag.bron.type === "volgorde" ? (
        <>
          <p className="text-center text-lg sm:text-2xl font-bold text-white/80 -mt-2">
            Zet de delen in de juiste volgorde op je toestel.
          </p>
          <ul className="flex flex-wrap justify-center gap-3">
            {vraag.opties.map((deel, i) => (
              <li key={i} className="px-4 py-3 rounded-2xl bg-white/15 text-lg sm:text-2xl font-bold">
                {deel}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <OptieRaster opties={vraag.opties} media={vraag.optieMedia} />
          <OptieBronnen media={vraag.optieMedia} licht />
        </>
      )}

      <p className="text-xs text-white/60 text-center">
        Later binnen? Pincode <span className="font-mono font-bold">{code.slice(0, 3)} {code.slice(3)}</span>
      </p>
    </div>
  );
}

export function OptieRaster({
  opties,
  media,
  juist,
  verdeling,
  totaal,
}: {
  opties: string[];
  media?: (QuizMedia | null)[];
  juist?: number[];
  verdeling?: number[];
  totaal?: number;
}) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {opties.map((optie, i) => {
        const stijl = stijlVoor(i);
        const isJuisteOptie = juist?.includes(i);
        const gedimd = juist && !isJuisteOptie;
        const n = verdeling?.[i] ?? 0;
        const pct = totaal ? Math.round((n / totaal) * 100) : 0;
        return (
          <li
            key={i}
            className={`relative overflow-hidden rounded-2xl ${stijl.vlak} text-white flex items-center gap-4 p-4 sm:p-5 min-h-20 transition-opacity ${
              gedimd ? "opacity-40" : ""
            }`}
          >
            <Vorm vorm={stijl.vorm} className="w-8 h-8 shrink-0" />
            <span className="sr-only">{VORM_NAAM[stijl.vorm]}:</span>
            {media?.[i] ? (
              <span className="flex-1 flex items-center gap-3 min-w-0">
                <img
                  src={media[i]!.url}
                  alt={media[i]!.alt || optie}
                  className="h-24 sm:h-32 max-w-[60%] object-contain rounded-xl bg-white"
                />
                {optie && optie !== media[i]!.alt && (
                  <span className="text-lg sm:text-xl font-bold leading-snug">{optie}</span>
                )}
              </span>
            ) : (
              <span className="text-lg sm:text-2xl font-bold leading-snug flex-1">
                <Opmaak tekst={optie} />
              </span>
            )}
            {isJuisteOptie && <CheckCircle2 className="w-8 h-8 shrink-0" aria-label="juist" />}
            {verdeling && (
              <span className="font-mono text-lg font-black shrink-0" title={`${pct}%`}>
                {n}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Een dia: titel, beeld en tekst. Niemand antwoordt; de leraar gaat verder als de klas klaar is. */
export function DiaScherm({ vraag, nr, totaal }: { vraag: WedstrijdVraag; nr: number; totaal: number }) {
  const regels = (vraag.bron.explanation ?? "").split("\n").map((r) => r.trim()).filter(Boolean);
  return (
    <div className="flex flex-col gap-5">
      <span className="text-sm font-bold text-white/80">
        {nr + 1} van {totaal} · Uitleg
      </span>
      {vraag.bron.question && (
        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight text-center">
          <Opmaak tekst={vraag.bron.question} />
        </h1>
      )}
      {vraag.bron.media && (
        <div className="bg-white/5 rounded-2xl p-2">
          <VraagMedia media={vraag.bron.media} groot />
        </div>
      )}
      {regels.length > 1 ? (
        <ul className="space-y-2 text-lg sm:text-2xl leading-relaxed list-disc pl-8">
          {regels.map((r, i) => (
            <li key={i}>
              <Opmaak tekst={r.replace(/^[-•]\s*/, "")} />
            </li>
          ))}
        </ul>
      ) : (
        regels[0] && (
          <p className="text-lg sm:text-2xl leading-relaxed text-center">
            <Opmaak tekst={regels[0]} />
          </p>
        )
      )}
    </div>
  );
}
