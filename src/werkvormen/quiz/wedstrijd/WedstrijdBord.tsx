"use client";

import React from "react";
import { ArrowRight, Square } from "lucide-react";
import { opslagGedeeld } from "@/lib/opslag";
import { Exercise, LiveSessie } from "@/lib/types";
import { type WedstrijdVraag } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { useWedstrijd } from "@/werkvormen/quiz/wedstrijd/useWedstrijd";
import { VOLSCHERM_KLASSE, VolledigSchermKnop, useVolledigScherm } from "@/components/VolledigScherm";

/**
 * Het bord van de leraar tijdens een quizwedstrijd. Het bord is de scheidsrechter: het
 * opent en sluit elke vraag, meet hoe snel een antwoord binnenkomt en rekent de punten uit.
 * Dat verloop zit in useWedstrijd; dit bestand toont wat er op het scherm staat. De
 * toestellen sturen alleen hun keuze in.
 */
import { Wachtruimte } from "@/werkvormen/quiz/wedstrijd/bord/Wachtruimte";
import { VraagScherm } from "@/werkvormen/quiz/wedstrijd/bord/VraagScherm";
import { UitlegScherm } from "@/werkvormen/quiz/wedstrijd/bord/UitlegScherm";
import { Tussenstand, Einde, Podium } from "@/werkvormen/quiz/wedstrijd/bord/Stand";
import { Afsluiter } from "@/werkvormen/quiz/wedstrijd/bord/Afsluiter";
import { DemoSpelers } from "@/werkvormen/quiz/wedstrijd/bord/DemoSpelers";

export function WedstrijdBord({
  sessie,
  oefening,
  vragen,
  onStop,
}: {
  sessie: LiveSessie;
  oefening: Exercise;
  vragen: WedstrijdVraag[];
  onStop: () => void;
}) {
  const {
    code,
    quiz,
    inst,
    spelers,
    antwoorden,
    huidig,
    isDia,
    isLaatste,
    resterend,
    rijen,
    statistiek,
    fout,
    bezig,
    start,
    sluitVraag,
    volgende,
    sluitAf,
    verwijderSpeler,
    verdeel,
  } = useWedstrijd({ begin: sessie, oefening, vragen, onStop });

  const volScherm = useVolledigScherm();
  const metPodium = inst.podium !== false;
  const eindLabel = metPodium ? "Naar het podium" : "Naar het einde";

  return (
    <div
      ref={volScherm.ref}
      className={volScherm.actief ? `${VOLSCHERM_KLASSE} space-y-4` : "max-w-5xl mx-auto space-y-4 u-fade"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={sluitAf}
          className="text-xs font-bold text-slate-500 hover:text-merk-900 flex items-center gap-1"
        >
          <Square className="w-3.5 h-3.5" />
          <span>Wedstrijd stoppen</span>
        </button>
        <span className="text-xs font-bold text-slate-500">
          {inst.spelvorm === "rustig" ? "Rustig" : "Klassiek"} ·{" "}
          {inst.tijdUitQuiz
            ? "tijd per vraag zoals in de quiz"
            : inst.seconden
              ? `${inst.seconden} s per vraag`
              : "je sluit zelf af"}{" "}
          · reeksbonus{" "}
          {inst.reeksbonus ? "aan" : "uit"}
          {inst.teams > 0 && ` · ${inst.teams} teams`}
        </span>
        <VolledigSchermKnop
          actief={volScherm.actief}
          onClick={volScherm.wissel}
          className="text-xs font-bold text-slate-500 hover:text-merk-900 flex items-center gap-1"
        />
      </div>

      {fout && (
        <p role="alert" className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {fout}
        </p>
      )}

      <div className="bg-merk-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg min-h-[28rem]">
        {quiz.fase === "wachtruimte" && (
          <Wachtruimte
            code={code}
            titel={oefening.title}
            spelers={spelers}
            teams={inst.teams}
            onVerwijder={verwijderSpeler}
            onVerdeel={verdeel}
          />
        )}

        {quiz.fase === "vraag" && huidig && (
          <VraagScherm
            nr={quiz.vraagNr}
            totaal={vragen.length}
            vraag={huidig}
            resterend={resterend}
            binnen={antwoorden.length}
            spelers={spelers.length}
            code={code}
          />
        )}

        {quiz.fase === "uitleg" && huidig && (
          <UitlegScherm
            vraag={huidig}
            verdeling={quiz.verdeling ?? []}
            binnen={antwoorden.length}
            gegeven={quiz.gegeven}
          />
        )}

        {quiz.fase === "tussenstand" && (
          <Tussenstand rijen={rijen} nr={quiz.vraagNr} totaal={vragen.length} teams={inst.teams > 0} />
        )}

        {quiz.fase === "podium" &&
          (metPodium ? (
            <Podium rijen={rijen} teams={inst.teams > 0} />
          ) : (
            <Einde spelers={spelers.length} />
          ))}
      </div>

      {/* De knop die het verloop verder zet: altijd op dezelfde plek. */}
      {quiz.fase === "wachtruimte" && (
        <Hoofdknop onClick={start} bezig={bezig}>
          {spelers.length === 0 ? "Start toch, zonder deelnemers" : `Start de wedstrijd met ${spelers.length}`}
        </Hoofdknop>
      )}
      {quiz.fase === "vraag" && isDia && (
        <Hoofdknop onClick={volgende} bezig={bezig}>
          {isLaatste ? eindLabel : "Volgende vraag"}
        </Hoofdknop>
      )}
      {quiz.fase === "vraag" && !isDia && (
        <Hoofdknop onClick={sluitVraag} bezig={bezig} rustig>
          Sluit de vraag nu af
        </Hoofdknop>
      )}
      {(quiz.fase === "uitleg" || quiz.fase === "tussenstand") && (
        <Hoofdknop onClick={volgende} bezig={bezig}>
          {quiz.fase === "uitleg" && inst.tussenstand === "elkeVraag" && !isLaatste
            ? "Toon de tussenstand"
            : isLaatste
              ? eindLabel
              : "Volgende vraag"}
        </Hoofdknop>
      )}

      {quiz.fase === "podium" && (
        <Afsluiter
          oefening={oefening}
          vragen={vragen}
          statistiek={statistiek}
          onSluit={sluitAf}
        />
      )}

      {!opslagGedeeld && (
        <DemoSpelers code={code} quiz={quiz} spelers={spelers} antwoorden={antwoorden} />
      )}
    </div>
  );
}

/* ── Onderdelen van het bord ────────────────────────────────────────────── */

function Hoofdknop({
  onClick,
  bezig,
  rustig,
  children,
}: {
  onClick: () => void;
  bezig: boolean;
  rustig?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={bezig}
      className={`w-full py-4 rounded-2xl font-bold text-base transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${
        rustig
          ? "bg-white border border-slate-300 text-slate-800 hover:border-merk"
          : "bg-merk-800 hover:bg-merk-900 text-white"
      }`}
    >
      <span>{children}</span>
      {!rustig && <ArrowRight className="w-5 h-5" />}
    </button>
  );
}
