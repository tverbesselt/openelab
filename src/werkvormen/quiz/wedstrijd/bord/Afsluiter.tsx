"use client";

import React, { useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { opslag, generateShortCode } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Exercise } from "@/lib/types";
import { type WedstrijdVraag } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { type VraagStatistiek } from "@/werkvormen/quiz/wedstrijd/useWedstrijd";


/**
 * Na het podium, alleen voor de leraar: waar de klas struikelde, en die vragen meteen
 * meegeven als Eenvoudige quiz om rustig te herhalen.
 */
export function Afsluiter({
  oefening,
  vragen,
  statistiek,
  onSluit,
}: {
  oefening: Exercise;
  vragen: WedstrijdVraag[];
  statistiek: VraagStatistiek[];
  onSluit: () => void;
}) {
  const { gebruiker } = useAuth();
  const [herhaal, setHerhaal] = useState<Exercise | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  const moeilijkst = vragen
    .map((v, i) => ({ v, ...statistiek[i] }))
    .filter((r) => r.fout > 0 && r.antwoorden > 0)
    .sort((a, b) => b.fout / b.antwoorden - a.fout / a.antwoorden)
    .slice(0, 3);

  const maakHerhaling = async () => {
    if (bezig || moeilijkst.length === 0) return;
    setBezig(true);
    setFout("");
    const nieuw: Exercise = {
      id: `quiz-${Date.now()}`,
      title: `Herhaling: ${oefening.title}`.slice(0, 200),
      description: "De vragen die in de quizwedstrijd het vaakst fout gingen, om op eigen tempo te herhalen.",
      category: "quiz",
      didacticGoal: "check",
      type: "quiz",
      creatorName: gebruiker?.naam ?? "Onbekend",
      creatorId: gebruiker?.id,
      visibility: "prive",
      shareCode: generateShortCode(),
      tags: ["Quiz", "Herhaling"],
      content: { questions: moeilijkst.map((r) => r.v.bron) },
      didacticConfig: { ...oefening.didacticConfig, showImmediateFeedback: true, allowRetryMissed: true },
      createdAt: new Date().toISOString().split("T")[0],
    };
    try {
      await opslag.maakOefeningen([nieuw]);
      setHerhaal(nieuw);
    } catch (e) {
      console.error("Herhaalquiz maken mislukt", e);
      setFout("De herhaalquiz maken is niet gelukt. Probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <div>
        <p className="text-xs font-bold text-slate-500 mb-1">Alleen voor jou</p>
        <h2 className="text-lg font-extrabold text-merk-900">Waar de klas struikelde</h2>
      </div>

      {moeilijkst.length === 0 ? (
        <p className="text-sm text-slate-600">Geen enkele vraag ging fout. Mooi zo.</p>
      ) : (
        <ol className="space-y-2">
          {moeilijkst.map((r) => (
            <li key={r.v.bron.id} className="flex items-start gap-3 text-sm">
              <span className="font-mono font-bold text-rose-700 shrink-0 w-12">
                {Math.round((r.fout / r.antwoorden) * 100)}%
              </span>
              <span className="text-slate-800">{r.v.bron.question}</span>
            </li>
          ))}
        </ol>
      )}
      {moeilijkst.length > 0 && <p className="text-xs text-slate-500">Percentage = deel van de antwoorden dat fout was.</p>}

      {herhaal ? (
        <div className="rounded-xl bg-merk-50 border border-merk/30 p-4 text-sm text-merk-900">
          <p className="font-bold mb-1">De herhaalquiz staat klaar in je bibliotheek</p>
          <p>
            Cursisten openen hem met de code <span className="font-mono font-black">{herhaal.shareCode}</span>, of via{" "}
            <Link href={`/oefen/${herhaal.id}`} className="underline font-bold">
              deze link
            </Link>
            .
          </p>
        </div>
      ) : (
        moeilijkst.length > 0 && (
          <button
            onClick={maakHerhaling}
            disabled={bezig}
            className="w-full py-3 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            {bezig ? "Bezig ..." : `Geef deze ${moeilijkst.length === 1 ? "vraag" : `${moeilijkst.length} vragen`} mee als Eenvoudige quiz`}
          </button>
        )
      )}
      {fout && <p role="alert" className="text-xs font-semibold text-rose-800">{fout}</p>}

      <button
        onClick={onSluit}
        className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm"
      >
        Wedstrijd afsluiten
      </button>
    </div>
  );
}
