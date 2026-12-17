"use client";

import React, { useState } from "react";
import { ChevronDown, Image as ImageIcon } from "lucide-react";
import { leesRegels, type Fotos } from "@/lib/begrippen";
import { uploadenGedeeld } from "@/lib/media";
import { OptieFoto } from "./MediaKiezer";

/**
 * Een foto bij elk begrip uit de lijst. Altijd optioneel, behalve voor een begrip zonder
 * betekenis: daar is de foto de betekenis. Zo maakt een leraar NT2 een lijst zonder
 * vertaling: alleen het woord op de regel, en een foto erbij.
 *
 * De foto's hangen aan het begrip zelf, niet aan de plaats in de lijst. Wie een regel
 * tussenvoegt of verplaatst, houdt dus zijn foto's.
 */
export function BegripFotos({
  tekst,
  fotos,
  onWijzig,
  onBezig,
}: {
  /** De lijst zoals ze in het invulveld staat. */
  tekst: string;
  fotos: Fotos;
  onWijzig: (fotos: Fotos) => void;
  /** Laat het formulier weten dat er nog een foto aan het uploaden is. */
  onBezig: (bezig: boolean) => void;
}) {
  // Elk begrip één keer: staat een woord twee keer in de lijst, dan delen ze hun foto.
  const regels = leesRegels(tekst).filter(
    (regel, index, alle) => regel.word && alle.findIndex((r) => r.word === regel.word) === index
  );
  const metFoto = regels.filter((r) => fotos[r.word]).length;
  const zonderIets = regels.filter((r) => !r.translation && !fotos[r.word]).length;

  // Wie alleen woorden intypt, heeft de foto's nodig: dan staat de lijst meteen open.
  const [zelfOpen, setZelfOpen] = useState<boolean | null>(null);
  const open = zelfOpen ?? (metFoto > 0 || zonderIets > 0);

  if (regels.length === 0) return null;

  const zet = (woord: string, foto: Fotos[string] | undefined) => {
    const nieuw = { ...fotos };
    if (foto) nieuw[woord] = foto;
    else delete nieuw[woord];
    onWijzig(nieuw);
  };

  return (
    <div className="rounded-xl border border-slate-200">
      <button
        type="button"
        onClick={() => setZelfOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <ImageIcon className="w-4 h-4 text-merk-800 shrink-0" />
          <span>
            <span className="block text-sm font-bold text-slate-800">Foto&apos;s bij je begrippen</span>
            <span className="block text-xs text-slate-500">
              {metFoto === 0
                ? "Mag, hoeft niet. Met een foto heeft een begrip geen betekenis in tekst nodig."
                : `${metFoto} van de ${regels.length} ${regels.length === 1 ? "begrip heeft" : "begrippen hebben"} een foto.`}
            </span>
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {regels.map((regel) => {
              const foto = fotos[regel.word];
              return (
                <li key={regel.word} className="flex flex-wrap items-center gap-2 py-2">
                  <OptieFoto
                    waarde={foto}
                    onWijzig={(m) => zet(regel.word, m)}
                    onBezig={onBezig}
                    label={regel.word}
                  />
                  {/* Met een foto staat er één vakje, zonder twee knoppen: zo blijven de woorden onder elkaar. */}
                  {foto && <span className="w-11 shrink-0" aria-hidden />}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-bold text-slate-900 truncate">{regel.word}</span>
                    {regel.translation ? (
                      <span className="block text-xs text-slate-600 truncate">{regel.translation}</span>
                    ) : foto ? (
                      <span className="block text-xs text-slate-600">De foto is de betekenis.</span>
                    ) : (
                      <span className="block text-xs font-semibold text-amber-800">
                        Nog geen betekenis: kies een foto, of dit begrip valt weg.
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="text-xs text-slate-500">
            Kies een eigen foto of zoek een vrije afbeelding. De foto staat op de kant van de
            betekenis. In de quiz ziet de cursist de foto en kiest hij het woord.
            {!uploadenGedeeld && " Demomodus: de foto's blijven in deze browser."}
          </p>
        </div>
      )}
    </div>
  );
}
