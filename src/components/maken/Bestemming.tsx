"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import type { Lesmap, Vakgroep, Zichtbaarheid } from "@/lib/types";
import { ZICHTBAARHEID } from "@/lib/labels";

/** Zichtbaarheid en map kiezen: twee keuzes die de leraar bewust maakt, niet wij. */
export function Bestemming({
  zichtbaarheid,
  setZichtbaarheid,
  groepen = [],
  groepId = "",
  setGroepId,
  mapId,
  setMapId,
  mappen,
}: {
  zichtbaarheid: Zichtbaarheid;
  setZichtbaarheid: (z: Zichtbaarheid) => void;
  /** De vakgroepen waar de leraar in zit. Zonder groepen valt er niet met een groep te delen. */
  groepen?: Vakgroep[];
  groepId?: string;
  setGroepId?: (id: string) => void;
  mapId: string;
  setMapId: (id: string) => void;
  mappen: Lesmap[];
}) {
  const kies = (keuze: Zichtbaarheid) => {
    setZichtbaarheid(keuze);
    // Wie maar in één vakgroep zit, hoeft die niet meer aan te duiden.
    if (keuze === "groep" && !groepen.some((g) => g.id === groepId) && groepen[0]) {
      setGroepId?.(groepen[0].id);
    }
  };

  return (
    <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 space-y-3">
      <p className="text-sm font-bold text-slate-800">Wie mag dit zien?</p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(["prive", "groep", "organisatie"] as const).map((keuze) => {
          const meta = ZICHTBAARHEID[keuze];
          const Icon = meta.icon;
          const actief = zichtbaarheid === keuze;
          const kanNiet = keuze === "groep" && groepen.length === 0;
          return (
            <button
              key={keuze}
              type="button"
              onClick={() => kies(keuze)}
              aria-pressed={actief}
              disabled={kanNiet}
              className={`text-left p-3 rounded-xl border-2 transition-colors ${
                actief
                  ? "bg-merk-50 border-merk-800"
                  : kanNiet
                    ? "bg-slate-50 border-slate-200 opacity-70"
                    : "bg-white border-slate-300 hover:border-merk-800 cursor-pointer"
              }`}
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Icon className="w-4 h-4 text-slate-600" />
                {meta.label}
                {actief && <CheckCircle2 className="w-4 h-4 text-merk-800 ml-auto" />}
              </span>
              <span className="block text-xs text-slate-600 mt-1 leading-snug">
                {kanNiet ? "Je zit nog in geen vakgroep." : meta.uitleg}
              </span>
            </button>
          );
        })}
      </div>

      {groepen.length === 0 && (
        <p className="text-xs text-slate-600">
          Wil je alleen met je vakcollega&apos;s delen?{" "}
          <Link
            href="/vakgroepen"
            target="_blank"
            className="font-bold text-merk-900 hover:underline"
          >
            Maak een vakgroep
          </Link>{" "}
          (opent in een nieuw tabblad).
        </p>
      )}

      {zichtbaarheid === "groep" && groepen.length > 0 && (
        <label className="block">
          <span className="block text-sm font-bold text-slate-800 mb-1">Met welke vakgroep?</span>
          <select
            value={groepId}
            onChange={(e) => setGroepId?.(e.target.value)}
            className="w-full p-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
          >
            {groepen.map((groep) => (
              <option key={groep.id} value={groep.id}>
                {groep.naam} ({groep.leden.length} {groep.leden.length === 1 ? "lid" : "leden"})
              </option>
            ))}
          </select>
        </label>
      )}

      {mappen.length > 0 && (
        <label className="block">
          <span className="block text-sm font-bold text-slate-800 mb-1">
            In een map plaatsen <span className="font-normal text-slate-500">(mag ook later)</span>
          </span>
          <select
            value={mapId}
            onChange={(e) => setMapId(e.target.value)}
            className="w-full p-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
          >
            <option value="">Geen map</option>
            {mappen.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
