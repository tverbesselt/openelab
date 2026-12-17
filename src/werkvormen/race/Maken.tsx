"use client";

import React, { useState } from "react";
import { Layers } from "lucide-react";
import type { Exercise } from "@/lib/types";
import { leesBegrippen, schrijfBegrippen, type Begrip } from "@/lib/begrippen";
import { STANDAARD_TAAL } from "@/lib/spraak";
import { useEigenOefeningen } from "@/lib/opslag";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "@/components/maken/Velden";
import { TaalKiezer } from "@/components/maken/TaalKiezer";
import { BegrippenVoorbeeld } from "@/components/maken/BegrippenVorm";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";
import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";
import { CIRCUITS } from "./circuitData";
import { AUTOMATISCH, circuitVan } from "./circuits";
import { MAX_WOORDEN, MIN_WOORDEN, PER_LEVEL_KEUZES, levelsVan, woordenUit } from "./logica";

/** De woorden van een bestaande oefening, als ze een woordenlijst heeft. */
function begrippenUit(ex: Exercise): Begrip[] {
  // Een kaart met alleen een foto heeft geen vertaling om in te typen: die doet niet mee.
  if (ex.type === "flashcard") {
    return ex.content.flashcards.filter((k) => k.back.trim()).map((k) => ({ word: k.front, translation: k.back }));
  }
  if (ex.type === "wordtrainer") return ex.content.wordTrainerItems.map((w) => ({ word: w.word, translation: w.translation }));
  if (ex.type === "race") return ex.content.race.woorden.map((w) => ({ word: w.a, translation: w.b }));
  return [];
}

/**
 * De lijst van je eigen flashcards en woordtrainers. Staat apart, zodat het zware ophalen
 * (met de inhoud erbij) pas gebeurt als de leraar erom vraagt.
 */
function UitEigenMateriaal({ onKies, nietId }: { onKies: (ex: Exercise) => void; nietId?: string }) {
  const { oefeningen, laden, fout } = useEigenOefeningen();
  const lijsten = oefeningen.filter((ex) => ex.id !== nietId && !ex.verwijderdOp && begrippenUit(ex).length > 0);

  if (laden) return <p className="text-xs text-slate-600">Je materiaal laden ...</p>;
  if (fout) return <p className="text-xs text-rose-800">{fout}</p>;
  if (lijsten.length === 0) {
    return <p className="text-xs text-slate-600">Je hebt nog geen flashcards of woordtrainer met woorden.</p>;
  }
  return (
    <ul className="max-h-56 overflow-y-auto divide-y divide-slate-200 rounded-xl border border-slate-200">
      {lijsten.map((ex) => (
        <li key={ex.id}>
          <button
            type="button"
            onClick={() => onKies(ex)}
            className="w-full text-left px-3 py-2 text-sm hover:bg-merk-50 focus:bg-merk-50 focus:outline-none"
          >
            <span className="font-semibold text-slate-900">{ex.title}</span>{" "}
            <span className="text-xs text-slate-500">{begrippenUit(ex).length} woorden</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function RaceVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "race");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [regels, setRegels] = useState(() =>
    bestaand ? schrijfBegrippen(bestaand.content.race.woorden.map((w) => ({ word: w.a, translation: w.b }))) : ""
  );
  const [taalB, setTaalB] = useState(bestaand?.didacticConfig.betekenisTaal ?? STANDAARD_TAAL);
  const [perLevel, setPerLevel] = useState(bestaand?.content.race.perLevel ?? 10);
  const [spelling, setSpelling] = useState(bestaand?.content.race.spelling ?? "soepel");
  // Een circuit dat niet meer bestaat valt terug op automatisch.
  const [circuit, setCircuit] = useState(circuitVan(bestaand?.content.race.circuit)?.id ?? AUTOMATISCH);
  const [kiezen, setKiezen] = useState(false);

  const { begrippen } = leesBegrippen(regels);
  const aantalLevels = levelsVan({ woorden: woordenUit(begrippen), perLevel }).length;

  const neemOver = (ex: Exercise) => {
    const nieuw = schrijfBegrippen(begrippenUit(ex));
    setRegels((nu) => (nu.trim() ? `${nu.trim()}\n${nieuw}` : nieuw));
    if (!titel.trim()) setTitel(ex.title);
    if (!regels.trim()) {
      p.setSpraakTaal(ex.didacticConfig.spraakTaal ?? STANDAARD_TAAL);
      setTaalB(ex.didacticConfig.betekenisTaal ?? STANDAARD_TAAL);
    }
    setKiezen(false);
  };

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (begrippen.length < MIN_WOORDEN) {
      p.setFout(
        `Een Woordrace heeft minstens ${MIN_WOORDEN} woorden nodig. Zet een puntkomma of een tab tussen het woord en de vertaling. Bijvoorbeeld: house;maison`
      );
      return;
    }
    if (begrippen.length > MAX_WOORDEN) {
      p.setFout(`Een Woordrace heeft hoogstens ${MAX_WOORDEN} woorden. Je lijst telt er ${begrippen.length}.`);
      return;
    }
    p.bewaar([
      {
        ...p.basis(),
        id: bestaand?.id ?? `race-${Date.now()}`,
        title: titel.trim(),
        description: "Woorden leren in levels: eerst herkennen, dan zelf schrijven, in twee richtingen.",
        category: "language",
        didacticGoal: "automate",
        type: "race",
        tags: bestaand?.tags ?? ["Woordenschat", "Woordrace"],
        content: { race: { woorden: woordenUit(begrippen, bestaand?.content.race.woorden), perLevel, spelling, ...(circuit === AUTOMATISCH ? {} : { circuit }) } },
        didacticConfig: { ...OEFEN_CONFIG, spraakTaal: p.spraakTaal, betekenisTaal: taalB },
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Waarover gaat het?" hint="Bijvoorbeeld: Engels-Frans — woordenschat hoofdstuk 1 tot 5">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je Woordrace"
          required
          className={INVOER}
        />
      </Veld>

      <div className="space-y-2">
        <Veld
          label="Je woordenlijst"
          hint={`Eén per regel: woord, puntkomma, vertaling. Plakken uit Excel of Word werkt ook. Tot ${MAX_WOORDEN} woorden.`}
        >
          <textarea
            rows={8}
            value={regels}
            onChange={(e) => setRegels(e.target.value)}
            placeholder={"house;maison\ncar;voiture\ntable;table\nchair;chaise"}
            required
            className={INVOER_MONO}
          />
        </Veld>

        <button
          type="button"
          onClick={() => setKiezen(!kiezen)}
          aria-expanded={kiezen}
          className="inline-flex items-center gap-2 text-sm font-semibold text-merk-800 hover:text-merk-900"
        >
          <Layers className="w-4 h-4" aria-hidden />
          <span>Neem de woorden van je flashcards of woordtrainer</span>
        </button>
        {kiezen && <UitEigenMateriaal onKies={neemOver} nietId={bestaand?.id} />}
      </div>

      <BegrippenVoorbeeld tekst={regels} />

      <TaalKiezer
        waarde={p.spraakTaal}
        onWijzig={p.setSpraakTaal}
        wat="je woorden"
        betekenis={{ waarde: taalB, onWijzig: setTaalB }}
      />

      <Veld
        label="Hoeveel woorden per level?"
        hint="Elk level is één circuit. Tien woorden is een rit van een paar minuten per keer."
      >
        <select value={perLevel} onChange={(e) => setPerLevel(Number(e.target.value))} className={INVOER}>
          {PER_LEVEL_KEUZES.map((n) => (
            <option key={n} value={n}>
              {n} woorden
            </option>
          ))}
        </select>
      </Veld>

      <Veld
        label="Op welk circuit?"
        hint="Automatisch geeft elk level een ander circuit: eerst Spa-Francorchamps, dan Monza, dan de Nürburgring, enzovoort."
      >
        <select value={circuit} onChange={(e) => setCircuit(e.target.value)} className={INVOER}>
          <option value={AUTOMATISCH}>Automatisch: elk level een ander circuit</option>
          {CIRCUITS.map((c) => (
            <option key={c.id} value={c.id}>
              Altijd {c.naam} ({c.land})
            </option>
          ))}
        </select>
      </Veld>

      <fieldset>
        <legend className="block text-sm font-bold text-slate-800 mb-2">Hoe streng is de spelling?</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(
            [
              ["soepel", "In de buurt is genoeg", "Accenten tellen niet, en een typfout mag. De cursist ziet wel altijd de juiste spelling."],
              ["exact", "Helemaal juist", "Elke letter en elk accent telt. Alleen hoofdletters maken niets uit."],
            ] as const
          ).map(([waarde, naam, uitleg]) => (
            <label
              key={waarde}
              className={`block rounded-xl border p-3 cursor-pointer ${
                spelling === waarde ? "border-merk-800 bg-merk-50" : "border-slate-300 bg-white"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <input
                  type="radio"
                  name="spelling"
                  value={waarde}
                  checked={spelling === waarde}
                  onChange={() => setSpelling(waarde)}
                />
                {naam}
              </span>
              <span className="block text-xs text-slate-600 mt-1">{uitleg}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Toelichting>
        Elk woord klimt drie treden: herkennen in beide richtingen en dan zelf schrijven. Een fout woord komt terug tot het lukt. Cursisten rijden elk alleen, op hun
        eigen tempo: er is geen klok en geen ranglijst.{" "}
        {begrippen.length >= MIN_WOORDEN && (
          <strong>
            {begrippen.length} woorden in {aantalLevels} {aantalLevels === 1 ? "level" : "levels"}.
          </strong>
        )}
      </Toelichting>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn Woordrace")} />
    </form>
  );
}
