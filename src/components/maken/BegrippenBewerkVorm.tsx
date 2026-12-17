"use client";

import React, { useState } from "react";
import { fotosVan, leesBegrippen, schrijfBegrippen, type Fotos } from "@/lib/begrippen";
import { begrippenVan, inhoudMetBegrippen, isBegrippenType } from "@/lib/begrippenBewerken";
import type { Exercise } from "@/lib/types";
import { STANDAARD_TAAL } from "@/lib/spraak";
import { knopTekst, type VormProps } from "@/werkvormen/soorten";
import { Veld, Foutmelding, MaakKnop, Toelichting, INVOER, INVOER_MONO } from "./Velden";
import { TaalKiezer } from "./TaalKiezer";
import { KaartKiezer, kaartKeuzes } from "./KaartKiezer";
import { BegrippenVoorbeeld } from "./BegrippenVorm";
import { BegripFotos } from "./BegripFotos";

/**
 * Flashcards, matching of de woordentrainer aanpassen. Die maak je samen uit één
 * begrippenlijst; aanpassen doe je per werkvorm, met dezelfde lijst als invoer.
 */
export default function BegrippenBewerkVorm(p: VormProps) {
  const bestaand = p.bestaand && isBegrippenType(p.bestaand.type) ? p.bestaand : undefined;
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [begrippen, setBegrippen] = useState(() =>
    bestaand ? schrijfBegrippen(begrippenVan(bestaand) ?? []) : ""
  );
  const [fotos, setFotos] = useState<Fotos>(() =>
    bestaand ? fotosVan(begrippenVan(bestaand) ?? []) : {}
  );
  const [uploads, setUploads] = useState(0);
  const [betekenisTaal, setBetekenisTaal] = useState(
    bestaand?.didacticConfig.betekenisTaal ?? STANDAARD_TAAL
  );
  const [betekenisEerst, setBetekenisEerst] = useState(
    bestaand?.didacticConfig.betekenisEerst === true
  );
  const [spreekVanzelf, setSpreekVanzelf] = useState(
    bestaand?.didacticConfig.spreekVanzelf === true
  );

  if (!bestaand) return null;

  // Matching heeft geen kaarten die je omdraait: daar valt niets te kiezen.
  const metKaarten = bestaand.type === "flashcard" || bestaand.type === "wordtrainer";
  // De woordentrainer laat typen en dicteren: daar heeft elk woord een betekenis in tekst nodig.
  const metFotos = bestaand.type === "flashcard" || bestaand.type === "matching";

  const bewaar = (e: React.FormEvent) => {
    e.preventDefault();
    const { begrippen: items } = leesBegrippen(begrippen, metFotos ? fotos : undefined);
    if (items.length === 0) {
      p.setFout(
        metFotos
          ? "Geef elk begrip een betekenis of een foto. Zet een puntkomma of een tab tussen het begrip en de betekenis, bijvoorbeeld maison;het huis. Of zet alleen het woord op de regel en kies er een foto bij."
          : "Zet een puntkomma of een tab tussen het begrip en de betekenis. Bijvoorbeeld: maison;het huis"
      );
      return;
    }
    p.setFout("");

    // Wat uit staat, gaat weg uit de oefening in plaats van als "false" te blijven staan.
    const rest = { ...bestaand.didacticConfig };
    delete rest.betekenisTaal;
    delete rest.betekenisEerst;
    delete rest.spreekVanzelf;

    const aangepast = {
      ...bestaand,
      title: titel.trim(),
      content: inhoudMetBegrippen(bestaand as Parameters<typeof inhoudMetBegrippen>[0], items),
      didacticConfig: {
        ...rest,
        spraakTaal: p.spraakTaal,
        ...(betekenisTaal !== STANDAARD_TAAL && { betekenisTaal }),
        ...(metKaarten
          ? kaartKeuzes(betekenisEerst, spreekVanzelf)
          : {
              ...(bestaand.didacticConfig.betekenisEerst && { betekenisEerst: true }),
              ...(bestaand.didacticConfig.spreekVanzelf && { spreekVanzelf: true }),
            }),
      },
    } as Exercise;
    p.bewaar([aangepast]);
  };

  return (
    <form onSubmit={bewaar} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Titel">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          required
          className={INVOER}
        />
      </Veld>

      <Veld
        label="Je begrippen"
        hint={
          metFotos
            ? "Eén per regel: begrip, puntkomma, betekenis. Plakken uit Excel of Word werkt ook, daar staan tabs tussen. Werk je zonder vertaling, bijvoorbeeld in NT2? Zet dan alleen het woord op elke regel en kies er hieronder een foto bij."
            : "Eén per regel: begrip, puntkomma, betekenis. Plakken uit Excel of Word werkt ook, daar staan tabs tussen."
        }
      >
        <textarea
          rows={10}
          value={begrippen}
          onChange={(e) => setBegrippen(e.target.value)}
          required
          className={INVOER_MONO}
        />
      </Veld>

      <Toelichting>
        Een voorbeeldzin{metFotos ? " of foto" : ""} bij een begrip blijft staan, zolang je het
        begrip zelf niet verandert. Je past alleen deze werkvorm aan: maakte je flashcards, matching en een quiz
        uit dezelfde lijst, dan pas je die elk apart aan.
      </Toelichting>

      <BegrippenVoorbeeld tekst={begrippen} fotos={metFotos ? fotos : undefined} />

      {metFotos && (
        <BegripFotos
          tekst={begrippen}
          fotos={fotos}
          onWijzig={setFotos}
          onBezig={(b) => setUploads((n) => Math.max(0, n + (b ? 1 : -1)))}
        />
      )}

      <TaalKiezer
        waarde={p.spraakTaal}
        onWijzig={p.setSpraakTaal}
        wat="je begrippen"
        betekenis={{ waarde: betekenisTaal, onWijzig: setBetekenisTaal }}
      />

      {metKaarten && (
        <KaartKiezer
          betekenisEerst={betekenisEerst}
          onBetekenisEerst={setBetekenisEerst}
          spreekVanzelf={spreekVanzelf}
          onSpreekVanzelf={setSpreekVanzelf}
        />
      )}

      {p.bestemming}

      <Foutmelding tekst={p.fout} />

      <MaakKnop bezig={p.bezig} uploads={uploads} label={knopTekst(p, "Bewaar")} />
    </form>
  );
}
