"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, CalendarClock } from "lucide-react";
import { opslag, useHerhalingen } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Exercise, FlashcardItem, Herhaling } from "@/lib/types";
import {
  aanDeBeurt,
  datumInWoorden,
  plan,
  volgendeBeurt,
  type Zelfoordeel,
} from "@/lib/herhalen";
import { kaartVoorHerhaling, talenVoorHerhaling } from "@/lib/herhaalkaarten";
import { isEigenLijstId, lijstAlsOefening } from "@/lib/eigenLijsten";
import { FlashcardPlayer } from "@/werkvormen/flashcard/FlashcardPlayer";
import { Studietip } from "@/components/Studietip";
import { FunctiePoort } from "@/components/FunctiePoort";

/*
 * Wat vandaag aan de beurt is, uit alle oefeningen door elkaar. Door elkaar is bewust:
 * gemengd oefenen (interleaving) werkt beter dan onderwerp per onderwerp.
 */

interface Beurt {
  kaart: FlashcardItem;
  oefening: Exercise;
  herhaling: Herhaling;
}

function HerhalenPaginaInhoud() {
  const { status, gebruiker } = useAuth();
  const { herhalingen, laden } = useHerhalingen();

  const [beurten, setBeurten] = useState<Beurt[] | null>(null);
  const planning = useRef<Map<string, Herhaling>>(new Map());

  const vandaagAanDeBeurt = useMemo(() => aanDeBeurt(herhalingen), [herhalingen]);
  const volgende = useMemo(() => volgendeBeurt(herhalingen), [herhalingen]);

  // De kaarten achter de planning ophalen: elke oefening maar één keer.
  useEffect(() => {
    if (laden) return;
    if (vandaagAanDeBeurt.length === 0) {
      setBeurten([]);
      return;
    }

    let actief = true;
    (async () => {
      planning.current = new Map(herhalingen.map((h) => [h.id, h]));
      const ids = [...new Set(vandaagAanDeBeurt.map((h) => h.oefeningId))];
      const uid = gebruiker?.id;
      const naam = gebruiker?.naam ?? "";
      const geladen = await Promise.all(
        ids.map((exId): Promise<Exercise | null> => {
          // Een eigen lijst staat onder het account van de cursist, niet bij het materiaal van leraren.
          if (isEigenLijstId(exId)) {
            return uid
              ? opslag
                  .eigenLijst(uid, exId)
                  .then((lijst) => (lijst ? lijstAlsOefening(lijst, naam) : null))
                  .catch(() => null)
              : Promise.resolve(null);
          }
          return opslag.oefening(exId).catch(() => null);
        })
      );
      if (!actief) return;

      const perId = new Map<string, Exercise>();
      // Wat de leraar in de prullenbak zette, hoeft niemand nog te herhalen.
      for (const ex of geladen) if (ex && !ex.verwijderdOp) perId.set(ex.id, ex);

      const lijst: Beurt[] = [];
      for (const herhaling of vandaagAanDeBeurt) {
        const oefening = perId.get(herhaling.oefeningId);
        if (!oefening) continue;
        const kaart = kaartVoorHerhaling(oefening, herhaling.kaartId);
        // Twee oefeningen kunnen een kaart met hetzelfde id hebben: de sleutel houdt ze uit elkaar.
        if (kaart) lijst.push({ kaart: { ...kaart, id: herhaling.id }, oefening, herhaling });
      }
      setBeurten(lijst);
    })();

    return () => {
      actief = false;
    };
  }, [laden, herhalingen, vandaagAanDeBeurt, gebruiker?.id, gebruiker?.naam]);

  const onthoud = useCallback(
    (kaartId: string, oordeel: Zelfoordeel) => {
      if (!gebruiker?.id || !beurten) return;
      const beurt = beurten.find((b) => b.kaart.id === kaartId);
      if (!beurt) return;

      const nieuw = plan(
        beurt.oefening.id,
        beurt.herhaling.kaartId,
        oordeel,
        planning.current.get(beurt.herhaling.id)
      );
      planning.current.set(nieuw.id, nieuw);
      opslag.bewaarHerhaling(gebruiker.id, nieuw).catch(() => {});
    },
    [gebruiker?.id, beurten]
  );

  // Elke kaart klinkt in de taal van de oefening waar ze uit komt.
  const talenVan = (kaartId: string) => {
    const beurt = beurten?.find((b) => b.kaart.id === kaartId);
    return beurt ? talenVoorHerhaling(beurt.oefening) : undefined;
  };

  if (status === "laden" || laden || beurten === null) {
    return <div className="h-64" aria-hidden />;
  }

  /* ── Niet aangemeld: uitleggen waarom dit iets voor jou is ─────────────── */
  if (!gebruiker) {
    return (
      <div className="max-w-md mx-auto text-center py-16 u-fade">
        <CalendarClock className="w-10 h-10 text-merk mx-auto mb-3" />
        <h1 className="text-2xl font-extrabold text-merk-900 tracking-tight mb-2">
          Herhalen op jouw tempo
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Meld je aan met je schoolaccount, dan onthoudt Open E-lab welke kaarten je al kende. Wat
          je moeilijk vond, komt sneller terug; wat vlot ging, pas veel later. Zo herhaal je
          precies op het moment dat je het dreigt te vergeten. Oefenen kan ook zonder aanmelden,
          alleen het spreiden werkt dan niet.
        </p>
        <Link
          href="/aanmelden"
          className="inline-flex px-4 py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors"
        >
          Aanmelden
        </Link>
      </div>
    );
  }

  /* ── Niets te doen ─────────────────────────────────────────────────────── */
  if (beurten.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-16 u-fade">
        <CalendarCheck className="w-10 h-10 text-merk mx-auto mb-3" />
        <h1 className="text-2xl font-extrabold text-merk-900 tracking-tight mb-2">
          {herhalingen.length === 0 ? "Nog niets om te herhalen" : "Je bent bij"}
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          {herhalingen.length === 0
            ? "Oefen eerst een set flashcards of woorden, of maak een quiz af. Wat je wist en wat nog niet, komt hier vanzelf terug op het juiste moment."
            : volgende
              ? `Vandaag staat er niets klaar. Je volgende kaarten komen ${datumInWoorden(volgende)}.`
              : "Vandaag staat er niets klaar."}
        </p>
        <Link
          href="/"
          className="inline-flex px-4 py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors"
        >
          Naar start
        </Link>
      </div>
    );
  }

  /* ── Herhalen ──────────────────────────────────────────────────────────── */
  const aantalOefeningen = new Set(beurten.map((b) => b.oefening.id)).size;

  return (
    <div className="space-y-6 u-fade">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Terug</span>
        </Link>

        <div className="text-center min-w-0">
          <p className="text-xs font-semibold text-slate-500">
            {beurten.length} {beurten.length === 1 ? "kaart" : "kaarten"} uit {aantalOefeningen}{" "}
            {aantalOefeningen === 1 ? "oefening" : "oefeningen"}
          </p>
          <h1 className="font-extrabold text-lg sm:text-xl text-merk-900 leading-tight">
            Herhalen voor vandaag
          </h1>
        </div>

        <span className="w-8 shrink-0" aria-hidden />
      </div>

      {aantalOefeningen > 1 && (
        <Studietip
          className="max-w-md mx-auto"
          tekst="Deze kaarten komen uit verschillende oefeningen, door elkaar. Zo moet je telkens even nadenken welke leerstof het is, en dat is precies wat blijft hangen."
        />
      )}

      <FlashcardPlayer
        cards={beurten.map((b) => b.kaart)}
        onBeoordeeld={onthoud}
        talenVan={talenVan}
        naRonde="Klaar voor vandaag. Wat je niet wist, komt morgen terug. Wat je wist, later. Je hoeft niets te onthouden, dat doen wij."
      />

      <p className="max-w-lg mx-auto text-xs text-slate-500 text-center">
        Een gemiste dag kost je niets: wat blijft staan, wacht gewoon op je.
      </p>
    </div>
  );
}

export default function HerhalenPagina() {
  return (
    <FunctiePoort functie="herhalen">
      <HerhalenPaginaInhoud />
    </FunctiePoort>
  );
}
