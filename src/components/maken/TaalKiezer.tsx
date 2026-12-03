"use client";

import React from "react";
import { TALEN } from "@/lib/spraak";
import { Veld } from "./Velden";

const KEUZELIJST =
  "w-full p-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none";

function Talen() {
  return (
    <>
      {TALEN.map((taal) => (
        <option key={taal.code} value={taal.code}>
          {taal.label}
        </option>
      ))}
    </>
  );
}

/**
 * Taal van de voorleesknop. Staat los van de taal van de app: een leraar Frans maakt
 * Nederlandstalige schermen met Franse woorden erin.
 *
 * Met `betekenis` erbij kiest de leraar ook de taal van de betekenis, zoals bij een
 * begrippenlijst Engels-Engels. Zonder klinkt de betekenis altijd Nederlands.
 */
export function TaalKiezer({
  waarde,
  onWijzig,
  wat,
  betekenis,
}: {
  waarde: string;
  onWijzig: (taal: string) => void;
  wat: string;
  betekenis?: { waarde: string; onWijzig: (taal: string) => void };
}) {
  if (!betekenis) {
    return (
      <Veld
        label="In welke taal staan je woorden?"
        hint={`De voorleesknop spreekt ${wat} in deze taal uit. De Nederlandse betekenis klinkt altijd Nederlands.`}
      >
        <select value={waarde} onChange={(e) => onWijzig(e.target.value)} className={KEUZELIJST}>
          <Talen />
        </select>
      </Veld>
    );
  }

  return (
    <fieldset>
      <legend className="block text-sm font-bold text-slate-800 mb-1">
        In welke taal staat elke kant?
      </legend>
      <span className="block text-xs text-slate-500 mb-2">
        De voorleesknop spreekt elke kant in haar eigen taal uit. Staan beide kanten in het
        Engels, zoals bij vraag en antwoord of onregelmatige werkwoorden, kies dan twee keer
        Engels.
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Veld label="Begrip (links van de puntkomma)">
          <select value={waarde} onChange={(e) => onWijzig(e.target.value)} className={KEUZELIJST}>
            <Talen />
          </select>
        </Veld>
        <Veld label="Betekenis (rechts van de puntkomma)">
          <select
            value={betekenis.waarde}
            onChange={(e) => betekenis.onWijzig(e.target.value)}
            className={KEUZELIJST}
          >
            <Talen />
          </select>
        </Veld>
      </div>
    </fieldset>
  );
}
