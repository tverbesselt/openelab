"use client";

import React, { useState } from "react";
import { leesZinnen, schrijfZinnen } from "@/lib/invoer";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "@/components/maken/Velden";
import { InleesKnop } from "@/components/maken/InleesKnop";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export function ZinbouwenVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "zinbouwen");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [zinnen, setZinnen] = useState(() => (bestaand ? schrijfZinnen(bestaand.content.ordenItems) : ""));

  const gelezen = leesZinnen(zinnen);

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (gelezen.length === 0) {
      p.setFout("Elke regel heeft minstens twee woorden nodig om te kunnen husselen.");
      return;
    }
    p.bewaar([
      {
        ...p.basis(),
        id: `zin-${Date.now()}`,
        title: titel.trim(),
        description: "Zet de woorden in de juiste volgorde.",
        category: "language",
        didacticGoal: "automate",
        type: "zinbouwen",
        tags: ["Zinsbouw"],
        content: { ordenItems: gelezen },
        didacticConfig: { ...OEFEN_CONFIG, spraakTaal: p.spraakTaal },
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Waarover gaat het?" hint="Bijvoorbeeld: NT2 — woordvolgorde in de hoofdzin">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je oefening"
          required
          className={INVOER}
        />
      </Veld>

      <Veld label="Je zinnen" hint="Eén zin per regel, gewoon zoals ze hoort te staan.">
        <textarea
          rows={6}
          value={zinnen}
          onChange={(e) => setZinnen(e.target.value)}
          placeholder={"Morgen ga ik naar de dokter.\nZij werkt elke zaterdag in de winkel.\nWij hebben gisteren samen gekookt."}
          required
          className={INVOER_MONO}
        />
      </Veld>

      <InleesKnop taal={p.spraakTaal} huidig={zinnen} onTekst={setZinnen} zinPerRegel />

      <Toelichting>
        Open E-lab haalt de woorden door elkaar. De cursist tikt ze in de juiste volgorde aan, dus
        er valt niets te slepen: dat werkt ook op een smartphone.{" "}
        {gelezen.length > 0 && (
          <strong>
            {gelezen.length} {gelezen.length === 1 ? "zin klaar" : "zinnen klaar"}.
          </strong>
        )}
      </Toelichting>

      {p.taalKiezer}
      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn zinnenoefening")} />
    </form>
  );
}

/* ── Stappen op volgorde ─────────────────────────────────────────────────── */
