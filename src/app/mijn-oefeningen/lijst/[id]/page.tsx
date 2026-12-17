"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, Pencil, Trash2 } from "lucide-react";
import { opslag, useEigenLijst } from "@/lib/opslag";
import { CursistPoort } from "@/components/CursistPoort";
import { GeenVerbinding, Melding } from "@/components/Melding";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { WERKVORMEN } from "@/lib/labels";
import type { Herhaling } from "@/lib/types";
import { datumInWoorden, plan, sleutel, type Zelfoordeel } from "@/lib/herhalen";
import { alsFlashcards, alsParen, alsWoorden, spelerInstellingen } from "@/lib/eigenLijsten";
import type { BegrippenType } from "@/lib/begrippenBewerken";
import { FlashcardPlayer } from "@/werkvormen/flashcard/FlashcardPlayer";
import { WordTrainerPlayer } from "@/werkvormen/wordtrainer/WordTrainerPlayer";
import { MatchingPlayer } from "@/werkvormen/matching/MatchingPlayer";

/*
 * Oefenen met een eigen lijst. Eén lijst, verschillende manieren: de cursist kiest zelf.
 * Een werkvorm die de beheerder uitzette, staat er niet bij.
 */

const MANIEREN: BegrippenType[] = ["flashcard", "wordtrainer", "matching"];

function Oefenen({ gebruikerId, id }: { gebruikerId: string; id: string }) {
  const router = useRouter();
  const { isAan } = useInstellingen();
  const { data: lijst, laden, fout } = useEigenLijst(id);
  const manieren = MANIEREN.filter((m) => isAan(m));
  const [gekozen, setGekozen] = useState<BegrippenType | null>(null);
  const manier = gekozen && manieren.includes(gekozen) ? gekozen : manieren[0];
  const [volgendeKeer, setVolgendeKeer] = useState<string | null>(null);
  const [bevestig, setBevestig] = useState(false);
  const [wisFout, setWisFout] = useState("");
  const [bezig, setBezig] = useState(false);
  const herhalenAan = isAan("herhalen");

  // De herhaalplanning van deze cursist, zoals op de gewone oefenpagina.
  const planning = useRef<Map<string, Herhaling>>(new Map());
  useEffect(() => {
    if (!herhalenAan) return;
    let actief = true;
    opslag
      .herhalingen(gebruikerId)
      .then((items) => {
        if (actief) planning.current = new Map(items.map((h) => [h.id, h]));
      })
      .catch(() => {
        // Zonder planning oefent de cursist gewoon verder; alleen het spreiden valt weg.
      });
    return () => {
      actief = false;
    };
  }, [gebruikerId, herhalenAan]);

  const onthoud = useCallback(
    (kaartId: string, oordeel: Zelfoordeel) => {
      if (!herhalenAan) return;
      const nieuw = plan(id, kaartId, oordeel, planning.current.get(sleutel(id, kaartId)));
      planning.current.set(nieuw.id, nieuw);
      setVolgendeKeer(nieuw.volgende);
      opslag.bewaarHerhaling(gebruikerId, nieuw).catch(() => {});
    },
    [gebruikerId, id, herhalenAan]
  );

  if (laden) return <div className="h-64" aria-hidden />;
  if (fout) return <GeenVerbinding terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }} />;
  if (!lijst) {
    return (
      <Melding titel="Deze lijst bestaat niet" terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }}>
        Misschien heb je ze verwijderd, of is ze van een ander account.
      </Melding>
    );
  }

  const verwijder = async () => {
    if (bezig) return;
    setBezig(true);
    setWisFout("");
    try {
      await opslag.wisEigenLijst(gebruikerId, id);
      router.push("/mijn-oefeningen");
    } catch {
      setWisFout("Verwijderen is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
      setBezig(false);
    }
  };

  const instellingen = spelerInstellingen(lijst);

  return (
    <div className="space-y-6 u-fade">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <Link
          href="/mijn-oefeningen"
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Terug</span>
        </Link>

        <div className="text-center min-w-0">
          <p className="text-xs font-semibold text-slate-500">
            Eigen lijst · {lijst.kaarten.length} {lijst.kaarten.length === 1 ? "kaart" : "kaarten"}
          </p>
          <h1 className="font-extrabold text-lg sm:text-xl text-merk-900 leading-tight line-clamp-1">
            {lijst.titel}
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Link
            href={`/mijn-oefeningen/lijst/${id}/aanpassen`}
            className="p-2 rounded-xl text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors"
            title="Lijst aanpassen"
            aria-label="Lijst aanpassen"
          >
            <Pencil className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => setBevestig(true)}
            className="p-2 rounded-xl text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
            title="Lijst verwijderen"
            aria-label="Lijst verwijderen"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {bevestig && (
        <div role="alertdialog" aria-labelledby="wis-titel" className="max-w-lg mx-auto rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4">
          <p id="wis-titel" className="text-sm font-bold text-rose-900">
            Deze lijst verwijderen?
          </p>
          <p className="text-sm text-rose-900 mt-1">
            De {lijst.kaarten.length} kaarten en wat je ervan onthield, zijn dan voorgoed weg.
          </p>
          {wisFout && <p role="alert" className="text-sm font-semibold text-rose-900 mt-2">{wisFout}</p>}
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={verwijder}
              disabled={bezig}
              className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm transition-colors disabled:opacity-50"
            >
              Ja, verwijder
            </button>
            <button
              type="button"
              onClick={() => setBevestig(false)}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-sm hover:border-slate-400 transition-colors"
            >
              Nee, hou ze
            </button>
          </div>
        </div>
      )}

      {manieren.length === 0 ? (
        <Melding titel="Oefenen kan nu even niet" terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }}>
          De werkvormen voor een eigen lijst staan uit in Open E-lab. Je lijst blijft bewaard.
        </Melding>
      ) : (
        <>
          {manieren.length > 1 && (
            <div role="group" aria-label="Hoe wil je oefenen?" className="flex flex-wrap justify-center gap-2">
              {manieren.map((m) => {
                const Icon = WERKVORMEN[m].icon;
                const actief = m === manier;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setGekozen(m)}
                    aria-pressed={actief}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-sm font-bold transition-colors ${
                      actief
                        ? "bg-merk-800 border-merk-800 text-white"
                        : "bg-white border-slate-300 text-slate-700 hover:border-merk-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {WERKVORMEN[m].label}
                  </button>
                );
              })}
            </div>
          )}

          {/* De sleutel start de speler opnieuw als de cursist een andere manier kiest. */}
          <div className="py-4" key={`${manier}-${lijst.bijgewerktOp}`}>
            {manier === "flashcard" && (
              <FlashcardPlayer cards={alsFlashcards(lijst)} didacticConfig={instellingen} onBeoordeeld={onthoud} />
            )}
            {manier === "wordtrainer" && (
              <WordTrainerPlayer
                items={alsWoorden(lijst)}
                title={lijst.titel}
                didacticConfig={instellingen}
                onBeoordeeld={onthoud}
              />
            )}
            {manier === "matching" && <MatchingPlayer pairs={alsParen(lijst)} />}
          </div>

          {herhalenAan && manier !== "matching" && (
            <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2">
              <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {volgendeKeer
                  ? `We onthouden wat je wist. Deze kaart komt ${datumInWoorden(volgendeKeer)} terug bij Herhalen.`
                  : "We onthouden wat je wist. Je kaarten komen op het juiste moment terug bij Herhalen: wat je niet wist morgen al, wat je wist pas na dagen."}
              </span>
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function EigenLijstPagina() {
  const id = useParams().id as string;
  return (
    <CursistPoort functie="zelfmaken" pad={`/mijn-oefeningen/lijst/${id}`}>
      {(gebruiker) => <Oefenen gebruikerId={gebruiker.id} id={id} />}
    </CursistPoort>
  );
}
