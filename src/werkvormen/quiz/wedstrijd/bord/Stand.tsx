"use client";

import React, { useEffect } from "react";
import { Trophy } from "lucide-react";
import { TOP, type StandRij } from "@/werkvormen/quiz/wedstrijd/spelregels";


export function Tussenstand({
  rijen,
  nr,
  totaal,
  teams,
}: {
  rijen: (StandRij & { plaats: number })[];
  nr: number;
  totaal: number;
  teams: boolean;
}) {
  const top = rijen.slice(0, TOP);
  return (
    <div>
      <p className="text-sm font-bold text-white/70 mb-1">
        Na vraag {nr + 1} van {totaal}
      </p>
      <h1 className="text-2xl sm:text-4xl font-extrabold mb-6">Tussenstand</h1>
      {top.length === 0 ? (
        <p className="text-white/70">Nog geen deelnemers.</p>
      ) : (
        <ol className="space-y-2">
          {top.map((r) => (
            <li
              key={r.sleutel}
              className="u-rise flex items-center gap-4 rounded-2xl bg-white/10 px-5 py-3 text-lg sm:text-xl"
            >
              <span className="w-8 font-black text-white/70 tabular-nums">{r.plaats}</span>
              <span className="flex-1 font-bold truncate">
                {r.naam}
                {r.leden !== undefined && (
                  <span className="ml-2 text-sm font-bold text-white/60">
                    {r.leden} {r.leden === 1 ? "speler" : "spelers"}
                  </span>
                )}
              </span>
              {r.winst !== undefined && r.winst > 0 && (
                <span className="text-sm font-bold text-emerald-300">+{r.winst}</span>
              )}
              <span className="font-mono font-black tabular-nums">{r.punten}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-5 text-sm text-white/70">
        {teams
          ? "De teamscore is het gemiddelde van de leden. Je eigen punten staan op je toestel."
          : "Je eigen plaats staat op je toestel."}
      </p>
    </div>
  );
}

/** Het einde zonder podium: geen namen, geen rangschikking. */
export function Einde({ spelers }: { spelers: number }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-3 min-h-[24rem]">
      <Trophy className="w-14 h-14 text-amber-300" />
      <h1 className="text-3xl sm:text-5xl font-extrabold">Dat was de laatste vraag</h1>
      <p className="text-lg text-white/80">
        {spelers === 1 ? "1 deelnemer deed mee" : `${spelers} deelnemers deden mee`}. Iedereen ziet zijn punten
        op zijn toestel.
      </p>
    </div>
  );
}

export function Podium({ rijen, teams }: { rijen: (StandRij & { plaats: number })[]; teams: boolean }) {
  // Rustige confetti, één keer, en niet voor wie minder beweging wil.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.35 }, disableForReducedMotion: true })
      )
      .catch(() => {});
  }, []);

  const [eerste, tweede, derde] = rijen;
  const blokken = [
    { s: tweede, hoogte: "h-28", plek: 2 },
    { s: eerste, hoogte: "h-40", plek: 1 },
    { s: derde, hoogte: "h-20", plek: 3 },
  ];

  return (
    <div className="text-center">
      <Trophy className="w-10 h-10 mx-auto mb-2 text-amber-300" />
      <h1 className="text-2xl sm:text-4xl font-extrabold mb-2">Het podium</h1>
      <p className="text-sm text-white/70 mb-6">
        {teams ? "Per team, met het gemiddelde van de leden" : "Op punten"}
      </p>
      {rijen.length === 0 ? (
        <p className="text-white/70">Er deed niemand mee.</p>
      ) : (
        <div className="flex items-end justify-center gap-3 sm:gap-6">
          {blokken.map(({ s, hoogte, plek }) => (
            <div key={plek} className="w-28 sm:w-44 flex flex-col items-center">
              {s ? (
                <>
                  <span className="font-bold text-base sm:text-xl leading-tight mb-1 break-words">{s.naam}</span>
                  <span className="font-mono text-sm text-white/80 mb-2">{s.punten}</span>
                </>
              ) : (
                <span className="mb-2 text-white/40">—</span>
              )}
              <div
                className={`w-full ${hoogte} rounded-t-2xl flex items-start justify-center pt-2 text-3xl font-black ${
                  plek === 1 ? "bg-amber-300 text-merk-900" : "bg-white/20"
                }`}
              >
                {s ? s.plaats : ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
