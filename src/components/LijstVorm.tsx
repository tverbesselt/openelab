"use client";

import React, { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { opslag } from "@/lib/opslag";
import { STANDAARD_TAAL, TALEN } from "@/lib/spraak";
import {
  MAX_KAARTEN,
  MAX_TEKENS,
  MAX_TITEL,
  nieuwKaartId,
  nieuwLijstId,
  schoneKaarten,
  watOntbreekt,
  type EigenKaart,
  type EigenLijst,
} from "@/lib/eigenLijsten";
import { Foutmelding } from "@/components/maken/Velden";
import { Studietip } from "@/components/Studietip";

/*
 * Het formulier waarmee een cursist een eigen lijst maakt of aanpast: een naam, de taal van
 * elke kant en de kaarten, rij per rij. Bewust eenvoudig: twee vakken per kaart, eerst
 * ontworpen voor een gsm.
 */

const VAK =
  "w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 placeholder-slate-400 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none";

/** Zoveel lege rijen staan er klaar in een nieuwe lijst. */
const BEGINRIJEN = 4;

function legeRijen(aantal: number, bestaand: EigenKaart[]): EigenKaart[] {
  const rijen = [...bestaand];
  for (let i = 0; i < aantal; i++) rijen.push({ id: nieuwKaartId(rijen), voor: "", achter: "" });
  return rijen;
}

export function LijstVorm({
  gebruikerId,
  begin,
  onBewaard,
  onAnnuleer,
}: {
  gebruikerId: string;
  /** De lijst die aangepast wordt; leeg voor een nieuwe lijst. */
  begin?: EigenLijst;
  onBewaard: (lijst: EigenLijst) => void;
  onAnnuleer: () => void;
}) {
  const [titel, setTitel] = useState(begin?.titel ?? "");
  const [taal, setTaal] = useState(begin?.taal ?? STANDAARD_TAAL);
  const [betekenisTaal, setBetekenisTaal] = useState(begin?.betekenisTaal ?? STANDAARD_TAAL);
  const [kaarten, setKaarten] = useState<EigenKaart[]>(() =>
    begin ? legeRijen(1, begin.kaarten) : legeRijen(BEGINRIJEN, [])
  );
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);
  /** De rij die net bijkwam: daar gaat de cursor naartoe. */
  const nieuweRij = useRef<string | null>(null);

  const wijzig = (id: string, kant: "voor" | "achter", waarde: string) => {
    setFout("");
    setKaarten((rijen) => rijen.map((k) => (k.id === id ? { ...k, [kant]: waarde } : k)));
  };

  const voegToe = () => {
    setKaarten((rijen) => {
      if (rijen.length >= MAX_KAARTEN) return rijen;
      const id = nieuwKaartId(rijen);
      nieuweRij.current = id;
      return [...rijen, { id, voor: "", achter: "" }];
    });
  };

  const haalWeg = (id: string) => {
    setFout("");
    setKaarten((rijen) => (rijen.length > 1 ? rijen.filter((k) => k.id !== id) : rijen));
  };

  const bewaar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bezig) return;
    const ontbreekt = watOntbreekt(titel, kaarten);
    if (ontbreekt) {
      setFout(ontbreekt);
      return;
    }
    const nu = new Date().toISOString();
    const lijst: EigenLijst = {
      id: begin?.id ?? nieuwLijstId(),
      titel: titel.trim().slice(0, MAX_TITEL),
      taal,
      betekenisTaal,
      kaarten: schoneKaarten(kaarten),
      gemaaktOp: begin?.gemaaktOp ?? nu,
      bijgewerktOp: nu,
    };
    setBezig(true);
    try {
      await opslag.bewaarEigenLijst(gebruikerId, lijst);
      onBewaard(lijst);
    } catch {
      setFout("Bewaren is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
      setBezig(false);
    }
  };

  const ingevuld = schoneKaarten(kaarten).length;

  return (
    <form onSubmit={bewaar} className="space-y-6">
      <label className="block">
        <span className="block text-sm font-bold text-slate-800 mb-1">Naam van je lijst</span>
        <span className="block text-xs text-slate-500 mb-2">Bijvoorbeeld: Woorden les 3, of Examen hoofdstuk 2</span>
        <input
          type="text"
          value={titel}
          onChange={(e) => {
            setTitel(e.target.value);
            setFout("");
          }}
          maxLength={MAX_TITEL}
          className={VAK}
        />
      </label>

      <fieldset>
        <legend className="block text-sm font-bold text-slate-800 mb-1">In welke taal staat elke kant?</legend>
        <span className="block text-xs text-slate-500 mb-2">
          Zo spreekt de voorleesknop elke kant juist uit.
        </span>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Voorkant</span>
            <select value={taal} onChange={(e) => setTaal(e.target.value)} className={VAK}>
              {TALEN.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Achterkant</span>
            <select value={betekenisTaal} onChange={(e) => setBetekenisTaal(e.target.value)} className={VAK}>
              {TALEN.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="block text-sm font-bold text-slate-800 mb-1">Je kaarten</legend>
        <span className="block text-xs text-slate-500 mb-3">
          Op de voorkant het woord of de vraag, op de achterkant de betekenis of het antwoord.
        </span>

        <ol className="space-y-3">
          {kaarten.map((kaart, index) => (
            <li key={kaart.id} className="flex items-start gap-2">
              <span className="w-6 pt-3 text-xs font-mono text-slate-500 tabular-nums shrink-0 text-right" aria-hidden>
                {index + 1}
              </span>
              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={kaart.voor}
                  onChange={(e) => wijzig(kaart.id, "voor", e.target.value)}
                  maxLength={MAX_TEKENS}
                  placeholder="Voorkant"
                  aria-label={`Kaart ${index + 1}, voorkant`}
                  autoFocus={nieuweRij.current === kaart.id}
                  className={VAK}
                />
                <input
                  type="text"
                  value={kaart.achter}
                  onChange={(e) => wijzig(kaart.id, "achter", e.target.value)}
                  maxLength={MAX_TEKENS}
                  placeholder="Achterkant"
                  aria-label={`Kaart ${index + 1}, achterkant`}
                  className={VAK}
                />
              </div>
              <button
                type="button"
                onClick={() => haalWeg(kaart.id)}
                disabled={kaarten.length <= 1}
                className="shrink-0 p-2.5 rounded-xl text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                title="Haal deze kaart weg"
                aria-label={`Haal kaart ${index + 1} weg`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={voegToe}
          disabled={kaarten.length >= MAX_KAARTEN}
          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-merk-800 text-merk-900 font-bold text-sm transition-colors disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Kaart erbij
        </button>
      </fieldset>

      <Studietip
        voor="cursist"
        tekst="Zelf kaarten maken is al leren: wie een vraag en een antwoord in eigen woorden schrijft, onthoudt ze beter."
      />

      <Foutmelding tekst={fout} />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={bezig}
          className="px-5 py-3 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors disabled:opacity-50"
        >
          {bezig ? "Bezig met bewaren ..." : "Bewaar en oefen"}
        </button>
        <button
          type="button"
          onClick={onAnnuleer}
          className="px-4 py-3 rounded-xl text-slate-600 hover:bg-slate-100 font-bold text-sm transition-colors"
        >
          Annuleer
        </button>
        <span className="text-xs text-slate-600" role="status">
          {ingevuld} {ingevuld === 1 ? "kaart" : "kaarten"} ingevuld
        </span>
      </div>
    </form>
  );
}
