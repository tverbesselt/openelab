"use client";

import React, { useState } from "react";
import { leesProcedures, schrijfProcedures } from "@/lib/invoer";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export function VolgordeVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "volgorde");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [procedures, setProcedures] = useState(() => (bestaand ? schrijfProcedures(bestaand.content.ordenItems) : ""));

  const gelezen = leesProcedures(procedures);

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (gelezen.length === 0) {
      p.setFout(
        "Zet de opdracht en de stappen op één regel, gescheiden door het teken >. Minstens twee stappen per procedure."
      );
      return;
    }
    p.bewaar([
      {
        ...p.basis(),
        id: `volg-${Date.now()}`,
        title: titel.trim(),
        description: "Zet de stappen in de juiste volgorde.",
        category: "practice",
        didacticGoal: "automate",
        type: "volgorde",
        tags: ["Procedure"],
        content: { ordenItems: gelezen },
        didacticConfig: OEFEN_CONFIG,
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Waarover gaat het?" hint="Bijvoorbeeld: Zorg — handelingen stap voor stap">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je oefening"
          required
          className={INVOER}
        />
      </Veld>

      <Veld
        label="Je procedures"
        hint="Eén per regel. Eerst de opdracht, dan de stappen, telkens met > ertussen."
      >
        <textarea
          rows={6}
          value={procedures}
          onChange={(e) => setProcedures(e.target.value)}
          placeholder={
            "Een wonde verzorgen > handen wassen > wonde spoelen > ontsmetten > verband aanbrengen\n" +
            "Een stopcontact vervangen > spanning afzetten > oude contactdoos losschroeven > draden aansluiten > vastschroeven > spanning terugzetten"
          }
          required
          className={INVOER_MONO}
        />
      </Veld>

      <Toelichting>
        De stappen verschijnen door elkaar; de cursist zet ze op volgorde.{" "}
        {gelezen.length > 0 && (
          <strong>
            {gelezen.length} {gelezen.length === 1 ? "procedure klaar" : "procedures klaar"}.
          </strong>
        )}
      </Toelichting>

      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn volgorde-oefening")} />
    </form>
  );
}

/* ── Sorteren ────────────────────────────────────────────────────────────── */
