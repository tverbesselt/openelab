"use client";

import React, { useState } from "react";
import { leesWerkwoorden, schrijfWerkwoorden } from "@/lib/invoer";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "@/components/maken/Velden";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export function WerkwoordenVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "werkwoorden");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [regels, setRegels] = useState(() => (bestaand ? schrijfWerkwoorden(bestaand.content.werkwoorden) : ""));

  const gelezen = leesWerkwoorden(regels);
  const aantalVormen = gelezen.reduce((som, w) => som + w.vormen.length, 0);

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    if (gelezen.length === 0) {
      p.setFout(
        "Zet per regel het werkwoord en de vormen: parler; je=parle; tu=parles; nous=parlons"
      );
      return;
    }
    p.bewaar([
      {
        ...p.basis(),
        id: `ww-${Date.now()}`,
        title: titel.trim(),
        description: "Vervoegingen inoefenen, door elkaar.",
        category: "language",
        didacticGoal: "automate",
        type: "werkwoorden",
        tags: ["Werkwoorden", "Grammatica"],
        content: { werkwoorden: gelezen },
        didacticConfig: { ...OEFEN_CONFIG, spraakTaal: p.spraakTaal },
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Waarover gaat het?" hint="Bijvoorbeeld: Frans — werkwoorden op -ER in de tegenwoordige tijd">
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
        label="Je werkwoorden"
        hint="Eén werkwoord per regel. Eerst de infinitief, dan de vormen als persoon=vorm, met een puntkomma ertussen."
      >
        <textarea
          rows={6}
          value={regels}
          onChange={(e) => setRegels(e.target.value)}
          placeholder={
            "parler; je=parle; tu=parles; il=parle; nous=parlons; vous=parlez; ils=parlent\n" +
            "habiter; j'=habite; tu=habites; nous=habitons"
          }
          required
          className={INVOER_MONO}
        />
      </Veld>

      <Toelichting>
        De vormen komen door elkaar aan bod, niet als rijtje. Dat voelt lastiger, maar zo moet
        een cursist telkens kiezen welke regel geldt, en dat is wat blijft hangen.{" "}
        {gelezen.length > 0 && (
          <strong>
            {gelezen.length} {gelezen.length === 1 ? "werkwoord" : "werkwoorden"} met {aantalVormen}{" "}
            {aantalVormen === 1 ? "vorm" : "vormen"}.
          </strong>
        )}
      </Toelichting>

      {p.taalKiezer}
      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn werkwoordenoefening")} />
    </form>
  );
}

/* ── Rekenen ─────────────────────────────────────────────────────────────── */
