"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export interface NieuweOpenVraag {
  vraag: string;
  modelantwoord: string;
}

export const LEEG_OPEN: NieuweOpenVraag = { vraag: "", modelantwoord: "" };

export function OpenVraagVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "openvraag");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [vragen, setVragen] = useState<NieuweOpenVraag[]>(() =>
    bestaand?.content.openVragen.length
      ? bestaand.content.openVragen.map((v) => ({ vraag: v.vraag, modelantwoord: v.modelantwoord }))
      : [{ ...LEEG_OPEN }]
  );

  const wijzig = (index: number, veld: keyof NieuweOpenVraag, waarde: string) =>
    setVragen(vragen.map((v, i) => (i === index ? { ...v, [veld]: waarde } : v)));

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    const bruikbaar = vragen.filter((v) => v.vraag.trim() && v.modelantwoord.trim());
    if (bruikbaar.length === 0) {
      p.setFout("Elke vraag heeft ook een modelantwoord nodig.");
      return;
    }

    p.bewaar([
      {
        ...p.basis(),
        id: `open-${Date.now()}`,
        title: titel.trim(),
        description: "Antwoord in eigen woorden en vergelijk met het modelantwoord.",
        category: "practice",
        didacticGoal: "check",
        type: "openvraag",
        tags: ["Open vraag"],
        content: {
          openVragen: bruikbaar.map((v, index) => ({
            id: `ov-${index}`,
            vraag: v.vraag.trim(),
            modelantwoord: v.modelantwoord.trim(),
          })),
        },
        didacticConfig: OEFEN_CONFIG,
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Titel van je oefening" hint="Bijvoorbeeld: Zorg — waarom handhygiëne telt">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je oefening"
          required
          className={INVOER}
        />
      </Veld>

      {vragen.map((vraag, index) => (
        <div key={index} className="rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Vraag {index + 1}</span>
            {vragen.length > 1 && (
              <button
                type="button"
                onClick={() => setVragen(vragen.filter((_, i) => i !== index))}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                aria-label={`Verwijder vraag ${index + 1}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <input
            type="text"
            value={vraag.vraag}
            onChange={(e) => wijzig(index, "vraag", e.target.value)}
            placeholder="Je vraag"
            required
            className={INVOER}
          />

          <textarea
            rows={3}
            value={vraag.modelantwoord}
            onChange={(e) => wijzig(index, "modelantwoord", e.target.value)}
            placeholder="Het antwoord waar de cursist het zijne mee vergelijkt"
            required
            aria-label={`Modelantwoord bij vraag ${index + 1}`}
            className={INVOER}
          />
        </div>
      ))}

      <button
        type="button"
        onClick={() => setVragen([...vragen, { ...LEEG_OPEN }])}
        className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-slate-600 hover:border-merk hover:text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
      >
        <Plus className="w-4 h-4" />
        <span>Nog een vraag</span>
      </button>

      <Toelichting>
        Er wordt niets automatisch nagekeken. De cursist schrijft eerst zelf, ziet dan jouw
        antwoord en beoordeelt zichzelf. Dat zelf formuleren is precies wat blijft hangen.
        Schrijf je modelantwoord daarom voluit, met de tussenstappen: voor een cursist met
        weinig voorkennis is een uitgewerkt voorbeeld de beste start.
      </Toelichting>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn open vragen")} />
    </form>
  );
}

/* ── Lezen met vragen ────────────────────────────────────────────────────── */
