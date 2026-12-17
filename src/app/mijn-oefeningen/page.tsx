"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookMarked, Plus } from "lucide-react";
import { opslag, useMijnOefeningen } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import type { GevolgdeMap, PlankItem } from "@/lib/types";
import { FunctiePoort } from "@/components/FunctiePoort";
import { GeenVerbinding, KNOP_VOL, Melding } from "@/components/Melding";
import { LijstRegel, MapRegel, PlankRegel } from "@/components/MijnOefeningen";
import { onthoudTerugNaAanmelden } from "@/lib/mijnOefeningen";

/*
 * Mijn oefeningen: wat de aangemelde cursist opende, en de mappen van zijn leraar die hij
 * volgt. Hier komt hij terecht zonder code. Alleen hijzelf ziet deze lijst.
 */

function MijnOefeningenInhoud() {
  const { status, gebruiker, isLeraar } = useAuth();
  const { magMeedoen } = useInstellingen();
  const { plank, gevolgd, lijsten, zelfMaken, laden, fout, setPlank, setGevolgd } = useMijnOefeningen();
  const [melding, setMelding] = useState("");

  if (status === "laden") return <div className="h-64" aria-hidden />;

  if (!gebruiker) {
    return (
      <div className="max-w-md mx-auto text-center py-16 u-fade">
        <BookMarked className="w-10 h-10 text-merk mx-auto mb-3" />
        <h1 className="text-2xl font-extrabold text-merk-900 tracking-tight mb-2">Mijn oefeningen</h1>
        <p className="text-sm text-slate-600 mb-6">
          Meld je aan met je schoolaccount. Dan onthoudt Open E-lab welke oefeningen je opende, en
          vind je ze hier terug zonder code. Oefenen kan ook zonder aanmelden.
        </p>
        <Link
          href="/aanmelden"
          onClick={() => onthoudTerugNaAanmelden("/mijn-oefeningen")}
          className={KNOP_VOL}
        >
          Aanmelden
        </Link>
      </div>
    );
  }

  if (isLeraar) {
    return (
      <Melding titel="Dit is een pagina voor cursisten" terug={{ href: "/bibliotheek?van=mij", label: "Naar mijn materiaal" }}>
        Cursisten vinden hier terug wat ze openden. Jouw eigen materiaal staat in de bibliotheek.
      </Melding>
    );
  }

  if (laden) return <div className="h-64" aria-hidden />;
  if (fout) return <GeenVerbinding />;

  const haalWeg = async (item: PlankItem) => {
    setMelding("");
    try {
      await opslag.haalVanPlank(gebruiker.id, item.id);
      setPlank(plank.filter((p) => p.id !== item.id));
      setMelding(`"${item.titel}" staat niet meer bij je oefeningen.`);
    } catch {
      setMelding("Weghalen is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    }
  };

  const ontvolg = async (map: GevolgdeMap) => {
    setMelding("");
    try {
      await opslag.ontvolgMap(gebruiker.id, map.id);
      setGevolgd(gevolgd.filter((m) => m.id !== map.id));
      setMelding(`Je volgt "${map.titel}" niet meer.`);
    } catch {
      setMelding("Dat is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    }
  };

  // Een werkvorm die de beheerder uitzette, opent niet: dan hoort ze ook niet in de lijst.
  const oefeningen = plank.filter((item) => magMeedoen(item.type));
  const leeg = oefeningen.length === 0 && gevolgd.length === 0 && lijsten.length === 0;
  const maakKnop = (
    <Link
      href="/mijn-oefeningen/maken"
      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-merk-800 text-merk-900 font-bold text-sm transition-colors"
    >
      <Plus className="w-4 h-4" />
      Maak een eigen lijst
    </Link>
  );

  return (
    <div className="max-w-2xl mx-auto space-y-10 u-fade">
      <header>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-merk-900 tracking-tight">
          Mijn oefeningen
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          Wat je opent terwijl je aangemeld bent, komt hier vanzelf te staan. Alleen jij ziet deze
          lijst.
        </p>
      </header>

      <p role="status" className={melding ? "text-sm text-slate-700 bg-slate-100 rounded-xl px-4 py-3" : "sr-only"}>
        {melding}
      </p>

      {leeg ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
          <BookMarked className="w-8 h-8 text-merk mx-auto mb-3" />
          <h2 className="font-extrabold text-lg text-slate-900 mb-1">Nog niets om te tonen</h2>
          <p className="text-sm text-slate-600 mb-5 max-w-sm mx-auto">
            Open een oefening met de code of de QR-code van je leraar. Ze staat hier de volgende
            keer klaar, zonder code.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/" className={KNOP_VOL}>
              Vul een code in
            </Link>
            {zelfMaken && maakKnop}
          </div>
        </div>
      ) : (
        <>
          {gevolgd.length > 0 && (
            <section aria-labelledby="mappen-titel">
              <h2 id="mappen-titel" className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600 mb-2">
                Mappen die ik volg
              </h2>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {gevolgd.map((map) => (
                  <MapRegel key={map.id} map={map} onWeg={ontvolg} />
                ))}
              </ul>
              <p className="text-xs text-slate-600 mt-2">
                Zet je leraar iets nieuws in een map, dan vind je het hier vanzelf.
              </p>
            </section>
          )}

          {zelfMaken && (
            <section aria-labelledby="eigen-titel">
              <h2 id="eigen-titel" className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600 mb-2">
                Zelf gemaakt
              </h2>
              {lijsten.length > 0 ? (
                <ul className="divide-y divide-slate-200 border-y border-slate-200 mb-3">
                  {lijsten.map((lijst) => (
                    <LijstRegel key={lijst.id} lijst={lijst} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-600 mb-3">
                  Typ je eigen woorden of vragen in en oefen ermee als flashcards.
                </p>
              )}
              {maakKnop}
            </section>
          )}

          {oefeningen.length > 0 && (
            <section aria-labelledby="oefeningen-titel">
              <h2 id="oefeningen-titel" className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600 mb-2">
                Van mijn leraar
              </h2>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {oefeningen.map((item) => (
                  <PlankRegel key={item.id} item={item} onWeg={haalWeg} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function MijnOefeningenPagina() {
  return (
    <FunctiePoort functie="mijnoefeningen">
      <MijnOefeningenInhoud />
    </FunctiePoort>
  );
}
