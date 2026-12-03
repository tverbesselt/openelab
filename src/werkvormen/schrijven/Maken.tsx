"use client";

import React, { useState } from "react";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { AI_NIVEAUS, MAX_INSTRUCTIE, niveauVan } from "@/lib/schrijfhulp";
import type { AiNiveau } from "@/lib/types";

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
  const { isAan } = useInstellingen();
  const [ai, setAi] = useState<AiNiveau>(niveauVan(begin).id);
  // Leeg betekent: de voorkeuze van het gekozen niveau.
  const [aiInstructie, setAiInstructie] = useState(begin?.aiInstructie ?? "");
  // Wie een opdracht met assistent aanpast, ziet de keuze ook als de assistent intussen uit staat.
  const toonAi = isAan("schrijfhulp") || ai !== "geen";
  const voorkeuze = niveauVan({ ai }).instructie;

  const kiesNiveau = (nieuw: AiNiveau) => {
    setAi(nieuw);
    // De aanpassing hoorde bij het vorige niveau.
    setAiInstructie("");
  };

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (!opdracht.trim()) {
      p.setFout("Schrijf op wat de cursist moet schrijven.");
      return;
    }
    const aantal = Math.round(Number(minWoorden));
    const eigen = aiInstructie.trim();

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
            ai,
            aiInstructie: ai !== "geen" && eigen !== voorkeuze ? eigen : "",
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

      {toonAi && (
        <fieldset className="space-y-3">
          <legend className="block text-sm font-bold text-slate-800">Schrijfassistent (AI)</legend>
          <p className="text-xs text-slate-500">
            Mag de cursist tijdens het schrijven iets vragen aan een AI-assistent? Jij kiest hoeveel die mag
            helpen. Je leest het hele gesprek achteraf, naast de tijdlijn.
          </p>
          <div className="grid sm:grid-cols-2 gap-2">
            {AI_NIVEAUS.map((niveau) => (
              <label
                key={niveau.id}
                className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  ai === niveau.id
                    ? "border-merk-800 bg-merk-50"
                    : "border-slate-300 bg-white hover:border-slate-400"
                }`}
              >
                <input
                  type="radio"
                  name="ai-niveau"
                  value={niveau.id}
                  checked={ai === niveau.id}
                  onChange={() => kiesNiveau(niveau.id)}
                  className="mt-0.5 accent-merk-800"
                />
                <span>
                  <span className="block text-sm font-bold text-slate-900">{niveau.label}</span>
                  <span className="block text-xs text-slate-600 mt-0.5">{niveau.uitleg}</span>
                </span>
              </label>
            ))}
          </div>

          {ai !== "geen" && (
            <>
              <Veld
                label="Wat de assistent mag"
                hint="De voorkeuze voor dit niveau. Pas ze aan als je iets anders wil, bijvoorbeeld: 'Antwoord altijd in het Frans.'"
              >
                <textarea
                  rows={5}
                  value={aiInstructie || voorkeuze}
                  onChange={(e) => setAiInstructie(e.target.value)}
                  maxLength={MAX_INSTRUCTIE}
                  className={INVOER}
                />
              </Veld>
              <Toelichting>
                De cursist leest vooraf dat zijn tekst en zijn vragen naar OpenAI gaan, zonder zijn naam, en dat jij
                het gesprek ziet. Een cursist kan per opdracht hoogstens 30 vragen stellen. De assistent volgt jouw
                afspraken meestal, maar niet altijd: lees het gesprek na als iets opvalt.
              </Toelichting>
            </>
          )}
        </fieldset>
      )}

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
