"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CursistPoort } from "@/components/CursistPoort";
import { LijstVorm } from "@/components/LijstVorm";
import { GeenVerbinding, Melding } from "@/components/Melding";
import { useEigenLijst } from "@/lib/opslag";

/* Een cursist past een eigen lijst aan: kaarten erbij, verbeteren of weghalen. */

function Aanpassen({ gebruikerId, id }: { gebruikerId: string; id: string }) {
  const router = useRouter();
  const { data: lijst, laden, fout, zet } = useEigenLijst(id);
  const terug = `/mijn-oefeningen/lijst/${id}`;

  if (laden) return <div className="h-64" aria-hidden />;
  if (fout) return <GeenVerbinding terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }} />;
  if (!lijst) {
    return (
      <Melding titel="Deze lijst bestaat niet" terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }}>
        Misschien heb je ze verwijderd, of is ze van een ander account.
      </Melding>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 u-fade">
      <Link
        href={terug}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Terug naar de lijst</span>
      </Link>

      <header>
        <h1 className="text-3xl font-extrabold text-merk-900 tracking-tight">Lijst aanpassen</h1>
        <p className="text-sm text-slate-600 mt-2">
          Wat je al kende, blijft onthouden: een kaart die blijft staan, houdt haar plaats in je
          herhaalplanning.
        </p>
      </header>

      <LijstVorm
        gebruikerId={gebruikerId}
        begin={lijst}
        onBewaard={(nieuw) => {
          zet(nieuw);
          router.push(terug);
        }}
        onAnnuleer={() => router.push(terug)}
      />
    </div>
  );
}

export default function LijstAanpassenPagina() {
  const id = useParams().id as string;
  return (
    <CursistPoort functie="zelfmaken" pad={`/mijn-oefeningen/lijst/${id}/aanpassen`}>
      {(gebruiker) => <Aanpassen gebruikerId={gebruiker.id} id={id} />}
    </CursistPoort>
  );
}
