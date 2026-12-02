"use client";

import React, { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import type { Exercise, Lesmap } from "@/lib/types";
import { opslag, generateShortCode } from "@/lib/opslag";
import { WERKVORMEN, type Eigenaar } from "@/lib/labels";
import { MAX_BYTES, alsNieuwMateriaal, leesBestand, type Ingelezen } from "@/lib/uitwisselen";

/** Zoveel oefeningen gaan er samen naar de databank: een oefening met foto's kan groot zijn. */
const PER_KEER = 5;

interface Props {
  maker: Eigenaar;
  onSluit: () => void;
  /** Wat erbij kwam: het nieuwe materiaal, en de map als de leraar er een liet maken. */
  onKlaar: (nieuwe: Exercise[], map?: Lesmap) => void;
}

/**
 * Een bestand inlezen dat eerder in Open E-lab bewaard werd. De leraar ziet eerst wat erin
 * zit; pas na zijn bevestiging komt het bij zijn materiaal, privé.
 */
export function Importeren({ maker, onSluit, onKlaar }: Props) {
  const [ingelezen, setIngelezen] = useState<Ingelezen | null>(null);
  const [bestandsnaam, setBestandsnaam] = useState("");
  const [inMap, setInMap] = useState(true);
  const [mapNaam, setMapNaam] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const kiezer = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sluitBijEscape = (e: KeyboardEvent) => e.key === "Escape" && !bezig && onSluit();
    window.addEventListener("keydown", sluitBijEscape);
    return () => window.removeEventListener("keydown", sluitBijEscape);
  }, [onSluit, bezig]);

  const lees = async (bestand: File | undefined) => {
    if (!bestand) return;
    setFout("");
    setIngelezen(null);
    setBestandsnaam(bestand.name);
    if (bestand.size > MAX_BYTES) {
      setFout("Dit bestand is te groot om in te lezen.");
      return;
    }
    try {
      const gelezen = leesBestand(await bestand.text());
      if (gelezen.oefeningen.length === 0) {
        setFout(
          gelezen.overgeslagen.length > 0
            ? `Er zit niets bruikbaars in dit bestand. ${gelezen.overgeslagen[0]}`
            : "Er zitten geen oefeningen in dit bestand."
        );
        return;
      }
      setIngelezen(gelezen);
      setInMap(!!gelezen.map);
      setMapNaam(gelezen.map?.title ?? bestand.name.replace(/\.[^.]+$/, ""));
    } catch (e) {
      setFout(e instanceof Error ? e.message : "Dit bestand kunnen we niet lezen.");
    }
  };

  const importeer = async () => {
    if (!ingelezen || bezig) return;
    setBezig(true);
    setFout("");
    const nieuwe = alsNieuwMateriaal(ingelezen.oefeningen, maker, generateShortCode);
    const gelukt: Exercise[] = [];
    try {
      for (let i = 0; i < nieuwe.length; i += PER_KEER) {
        const deel = nieuwe.slice(i, i + PER_KEER);
        await opslag.maakOefeningen(deel);
        gelukt.push(...deel);
      }
      let map: Lesmap | undefined;
      if (inMap && mapNaam.trim()) {
        map = {
          id: `map-${Date.now()}`,
          title: mapNaam.trim().slice(0, 200),
          description: ingelezen.map?.description ?? "",
          exerciseIds: gelukt.map((ex) => ex.id),
          creatorName: maker.naam,
          creatorId: maker.id,
          shareCode: generateShortCode(),
          createdAt: new Date().toISOString().split("T")[0],
        };
        await opslag.maakMap(map);
      }
      onKlaar(gelukt, map);
    } catch {
      // Wat al binnen is, blijft staan: de leraar ziet het in zijn materiaal.
      if (gelukt.length > 0) onKlaar(gelukt);
      setFout(
        gelukt.length > 0
          ? `${gelukt.length} van ${nieuwe.length} oefeningen zijn ingelezen. Bij de rest is het niet gelukt; probeer die opnieuw.`
          : "Inlezen is niet gelukt. Kijk je verbinding na en probeer opnieuw."
      );
    } finally {
      setBezig(false);
    }
  };

  const aantal = ingelezen?.oefeningen.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs u-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Materiaal inlezen uit een bestand"
    >
      <div className="flex min-h-full items-center justify-center p-4" onClick={() => !bezig && onSluit()}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 relative u-pop"
        >
          <button
            onClick={onSluit}
            disabled={bezig}
            aria-label="Sluiten"
            className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="mb-5 pr-8">
            <h3 className="font-extrabold text-lg text-merk-900 leading-snug">Inlezen uit een bestand</h3>
            <p className="text-sm text-slate-600 mt-1">
              Kies een bestand dat jij of een collega eerder in Open E-lab bewaarde. Wat erin zit, komt
              bij jouw materiaal, alleen voor jou zichtbaar en met nieuwe codes.
            </p>
          </div>

          <input
            ref={kiezer}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Bestand kiezen"
            onChange={(e) => {
              void lees(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => kiezer.current?.click()}
            disabled={bezig}
            className="w-full py-3 rounded-xl border border-dashed border-slate-300 text-slate-700 hover:border-merk hover:text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>{bestandsnaam ? "Kies een ander bestand" : "Kies een bestand"}</span>
          </button>
          {bestandsnaam && <p className="mt-2 text-xs text-slate-500 truncate">{bestandsnaam}</p>}

          {ingelezen && (
            <div className="mt-5 space-y-4">
              <div>
                <p className="text-sm font-bold text-slate-900 mb-2">
                  {aantal} {aantal === 1 ? "oefening" : "oefeningen"} gevonden
                </p>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-48 overflow-y-auto">
                  {ingelezen.oefeningen.map((ex, index) => (
                    <li key={index} className="px-3 py-2">
                      <span className="block text-sm font-semibold text-slate-800 truncate">{ex.title}</span>
                      <span className="block text-xs text-slate-500">{WERKVORMEN[ex.type].label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {ingelezen.overgeslagen.length > 0 && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  <p className="font-bold mb-1">Dit lezen we niet in:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {ingelezen.overgeslagen.slice(0, 5).map((regel, index) => (
                      <li key={index}>{regel}</li>
                    ))}
                    {ingelezen.overgeslagen.length > 5 && <li>en nog {ingelezen.overgeslagen.length - 5} andere.</li>}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={inMap}
                    onChange={(e) => setInMap(e.target.checked)}
                    className="w-4 h-4 accent-merk-800"
                  />
                  Zet ze samen in een nieuwe map
                </label>
                {inMap && (
                  <input
                    type="text"
                    value={mapNaam}
                    onChange={(e) => setMapNaam(e.target.value)}
                    aria-label="Naam van de nieuwe map"
                    maxLength={200}
                    className="w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={importeer}
                disabled={bezig || (inMap && !mapNaam.trim())}
                className="w-full py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-50 text-white font-bold text-sm transition-colors"
              >
                {bezig ? "Bezig met inlezen" : `Lees ${aantal} ${aantal === 1 ? "oefening" : "oefeningen"} in`}
              </button>
            </div>
          )}

          {fout && (
            <p role="alert" className="mt-4 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {fout}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
