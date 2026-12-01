"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { leesSorteerItems } from "@/lib/invoer";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export function SorterenVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "sorteren");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [bakjes, setBakjes] = useState(() =>
    bestaand
      ? bestaand.content.categorieen.map((naam, index) => ({
          naam,
          items: bestaand.content.sorteerItems
            .filter((item) => item.categorie === index)
            .map((item) => item.tekst)
            .join("\n"),
        }))
      : [
          { naam: "", items: "" },
          { naam: "", items: "" },
        ]
  );

  const wijzig = (index: number, veld: "naam" | "items", waarde: string) =>
    setBakjes(bakjes.map((b, i) => (i === index ? { ...b, [veld]: waarde } : b)));

  const gevuld = bakjes.filter((b) => b.naam.trim() && b.items.trim());

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (gevuld.length < 2) {
      p.setFout("Vul minstens twee bakjes in, elk met een naam en één item per regel.");
      return;
    }

    const categorieen = gevuld.map((b) => b.naam.trim());
    let teller = 0;
    const sorteerItems = gevuld.flatMap((bakje, index) => {
      const items = leesSorteerItems([bakje.items], index, teller);
      teller += items.length;
      return items;
    });

    if (sorteerItems.length === 0) {
      p.setFout("Er staat nog geen enkel item in je bakjes.");
      return;
    }

    p.bewaar([
      {
        ...p.basis(),
        id: `sort-${Date.now()}`,
        title: titel.trim(),
        description: "Verdeel de items over de juiste bakjes.",
        category: "practice",
        didacticGoal: "automate",
        type: "sorteren",
        tags: ["Sorteren"],
        content: { categorieen, sorteerItems },
        didacticConfig: OEFEN_CONFIG,
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Waarover gaat het?" hint="Bijvoorbeeld: NT2 — de of het">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je oefening"
          required
          className={INVOER}
        />
      </Veld>

      <div className="space-y-4">
        {bakjes.map((bakje, index) => (
          <div key={index} className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500">Bakje {index + 1}</span>
              {bakjes.length > 2 && (
                <button
                  type="button"
                  onClick={() => setBakjes(bakjes.filter((_, i) => i !== index))}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  aria-label={`Verwijder bakje ${index + 1}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <input
              type="text"
              value={bakje.naam}
              onChange={(e) => wijzig(index, "naam", e.target.value)}
              placeholder={index === 0 ? "de" : index === 1 ? "het" : "Naam van dit bakje"}
              aria-label={`Naam van bakje ${index + 1}`}
              className={INVOER}
            />

            <textarea
              rows={4}
              value={bakje.items}
              onChange={(e) => wijzig(index, "items", e.target.value)}
              placeholder={
                index === 0 ? "tafel\nstoel\nfiets" : index === 1 ? "huis\nboek\nraam" : "Eén item per regel"
              }
              aria-label={`Items van bakje ${index + 1}`}
              className={INVOER_MONO}
            />
          </div>
        ))}
      </div>

      {bakjes.length < 4 && (
        <button
          type="button"
          onClick={() => setBakjes([...bakjes, { naam: "", items: "" }])}
          className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-slate-600 hover:border-merk hover:text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Nog een bakje</span>
        </button>
      )}

      <Toelichting>
        De cursist krijgt de items één voor één te zien en kiest het juiste bakje. Twee tot vier
        bakjes werkt het best; meer wordt onoverzichtelijk op een smartphone.
      </Toelichting>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn sorteeroefening")} />
    </form>
  );
}

/* ── Open vraag ──────────────────────────────────────────────────────────── */
