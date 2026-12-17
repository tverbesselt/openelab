"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Folder, PencilLine, X } from "lucide-react";
import type { EigenLijst } from "@/lib/eigenLijsten";
import type { GevolgdeMap, PlankItem } from "@/lib/types";
import { WERKVORMEN } from "@/lib/labels";
import { kerenInWoorden, wanneerInWoorden } from "@/lib/mijnOefeningen";

/*
 * De regels van "Mijn oefeningen": één oefening die de cursist opende, of één map die hij
 * volgt. Dezelfde regels staan op de startpagina (de laatste drie) en op de pagina zelf.
 */

const WEG_KNOP =
  "shrink-0 p-2 rounded-xl text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors";

export function PlankRegel({ item, onWeg }: { item: PlankItem; onWeg?: (item: PlankItem) => void }) {
  // Een werkvorm die intussen verdween, mag de lijst niet breken.
  const werkvorm = WERKVORMEN[item.type] as (typeof WERKVORMEN)[keyof typeof WERKVORMEN] | undefined;
  const Icon = werkvorm?.icon ?? BookOpen;

  return (
    <li className="flex items-center gap-1">
      <Link href={`/oefen/${item.id}`} className="group min-w-0 flex-1 flex items-center gap-3 py-3.5">
        <Icon className="w-4 h-4 text-slate-500 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900 truncate group-hover:text-merk-900 transition-colors">
            {item.titel}
          </span>
          <span className="block text-xs text-slate-600">
            {werkvorm ? `${werkvorm.label} · ` : ""}
            {wanneerInWoorden(item.laatstGeopend)} geopend · {kerenInWoorden(item.keren)}
          </span>
        </span>
        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-merk group-hover:translate-x-0.5 transition-all shrink-0" />
      </Link>
      {onWeg && (
        <button
          type="button"
          onClick={() => onWeg(item)}
          className={WEG_KNOP}
          title="Haal weg uit Mijn oefeningen"
          aria-label={`Haal ${item.titel} weg uit Mijn oefeningen`}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </li>
  );
}

export function MapRegel({ map, onWeg }: { map: GevolgdeMap; onWeg?: (map: GevolgdeMap) => void }) {
  return (
    <li className="flex items-center gap-1">
      <Link href={`/mappen/${map.id}`} className="group min-w-0 flex-1 flex items-center gap-3 py-3.5">
        <Folder className="w-4 h-4 text-slate-500 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900 truncate group-hover:text-merk-900 transition-colors">
            {map.titel}
          </span>
          <span className="block text-xs text-slate-600">Map van je leraar</span>
        </span>
        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-merk group-hover:translate-x-0.5 transition-all shrink-0" />
      </Link>
      {onWeg && (
        <button
          type="button"
          onClick={() => onWeg(map)}
          className={WEG_KNOP}
          title="Volg deze map niet meer"
          aria-label={`Volg ${map.titel} niet meer`}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </li>
  );
}

/** Een eigen lijst van de cursist. Verwijderen doet hij op de pagina van de lijst zelf. */
export function LijstRegel({ lijst }: { lijst: EigenLijst }) {
  return (
    <li>
      <Link href={`/mijn-oefeningen/lijst/${lijst.id}`} className="group flex items-center gap-3 py-3.5">
        <PencilLine className="w-4 h-4 text-slate-500 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900 truncate group-hover:text-merk-900 transition-colors">
            {lijst.titel}
          </span>
          <span className="block text-xs text-slate-600">
            {lijst.kaarten.length} {lijst.kaarten.length === 1 ? "kaart" : "kaarten"} ·{" "}
            {wanneerInWoorden(lijst.bijgewerktOp)} aangepast
          </span>
        </span>
        <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-merk group-hover:translate-x-0.5 transition-all shrink-0" />
      </Link>
    </li>
  );
}
