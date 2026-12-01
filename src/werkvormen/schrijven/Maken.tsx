"use client";

import React, { useState } from "react";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

const MAX_OPDRACHT = 2000;

/**
 * Een schrijfopdracht: de cursist schrijft een tekst in de browser, onder een naam die hij
 * zelf kiest. De leraar ziet achteraf bij de oefening hoe elke tekst tot stand kwam.
 */
export function SchrijfVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "schrijven");
  const begin = bestaand?.content.schrijfopdracht;
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [opdracht, setOpdracht] = useState(begin?.opdracht ?? "");
  const [richtlijnen, setRichtlijnen] = useState(begin?.richtlijnen ?? "");
  const [minWoorden, setMinWoorden] = useState(begin?.minWoorden ? String(begin.minWoorden) : "");

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (!opdracht.trim()) {
      p.setFout("Schrijf op wat de cursist moet schrijven.");
      return;
    }
    const aantal = Math.round(Number(minWoorden));

    p.bewaar([
      {
        ...p.basis(),
        id: `schrijf-${Date.now()}`,
        title: titel.trim(),
        description: "Schrijf een tekst. Je leraar ziet daarna hoe je tekst gegroeid is.",
        category: "practice",
        didacticGoal: "check",
        type: "schrijven",
        tags: ["Schrijfopdracht"],
        content: {
          schrijfopdracht: {
            opdracht: opdracht.trim(),
            richtlijnen: richtlijnen.trim(),
            minWoorden: Number.isFinite(aantal) && aantal > 0 ? Math.min(aantal, 5000) : 0,
          },
        },
        didacticConfig: {
          showImmediateFeedback: false,
          allowRetryMissed: false,
          enableGamification: false,
        },
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Titel van je schrijfopdracht" hint="Bijvoorbeeld: NT2 — een klachtenmail schrijven">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je schrijfopdracht"
          required
          className={INVOER}
        />
      </Veld>

      <Veld label="De opdracht" hint="Wat moet de cursist schrijven? Dit staat de hele tijd boven het schrijfvlak.">
        <textarea
          rows={4}
          value={opdracht}
          onChange={(e) => setOpdracht(e.target.value)}
          maxLength={MAX_OPDRACHT}
          required
          placeholder="Schrijf een mail aan de verhuurder waarin je een probleem in je woning meldt."
          className={INVOER}
        />
      </Veld>

      <Veld
        label="Afspraken (mag leeg blijven)"
        hint="Opbouw, toon, wat wel en niet mag. Bijvoorbeeld: 'Schrijf zelf, zonder vertaalmachine of AI. Een woordenboek mag.'"
      >
        <textarea
          rows={3}
          value={richtlijnen}
          onChange={(e) => setRichtlijnen(e.target.value)}
          maxLength={MAX_OPDRACHT}
          placeholder="Aanspreking, drie alinea's, een beleefd slot."
          className={INVOER}
        />
      </Veld>

      <Veld label="Richtgetal voor de lengte (mag leeg blijven)" hint="In woorden. De cursist ziet een teller, maar kan ook met minder indienen.">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={5000}
          value={minWoorden}
          onChange={(e) => setMinWoorden(e.target.value)}
          placeholder="150"
          className={`${INVOER} max-w-40`}
        />
      </Veld>

      <Toelichting>
        De cursist kiest een naam en leest vooraf wat er bijgehouden wordt: wat hij typt, plakt
        en wist, en waar hij pauzeert. Jij ziet dat bij de oefening, per cursist, met een
        tijdlijn. Gebruik het om samen over het schrijven te praten: een geplakt stuk kan ook
        een citaat of een eigen kladversie zijn.
      </Toelichting>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn schrijfopdracht")} />
    </form>
  );
}
