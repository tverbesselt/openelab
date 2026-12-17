"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CursistPoort } from "@/components/CursistPoort";
import { LijstVorm } from "@/components/LijstVorm";
import { Melding } from "@/components/Melding";
import { useMijnOefeningen } from "@/lib/opslag";
import { MAX_LIJSTEN } from "@/lib/eigenLijsten";

/* Een cursist maakt een eigen lijst: woorden of vragen om zelf mee te oefenen. */

function Maken({ gebruikerId }: { gebruikerId: string }) {
  const router = useRouter();
  const { lijsten, laden } = useMijnOefeningen();

  if (laden) return <div className="h-64" aria-hidden />;

  if (lijsten.length >= MAX_LIJSTEN) {
    return (
      <Melding titel="Je hebt al veel lijsten" terug={{ href: "/mijn-oefeningen", label: "Naar Mijn oefeningen" }}>
        Je kan hoogstens {MAX_LIJSTEN} eigen lijsten bijhouden. Verwijder er een die je niet meer
        gebruikt, of zet nieuwe kaarten bij een bestaande lijst.
      </Melding>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 u-fade">
      <Link
        href="/mijn-oefeningen"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Mijn oefeningen</span>
      </Link>

      <header>
        <h1 className="text-3xl font-extrabold text-merk-900 tracking-tight">Een eigen lijst maken</h1>
        <p className="text-sm text-slate-600 mt-2">
          Typ je woorden of vragen in. Daarna oefen je ermee, zo vaak je wil. Alleen jij ziet deze lijst.
        </p>
      </header>

      <LijstVorm
        gebruikerId={gebruikerId}
        onBewaard={(lijst) => router.push(`/mijn-oefeningen/lijst/${lijst.id}`)}
        onAnnuleer={() => router.push("/mijn-oefeningen")}
      />
    </div>
  );
}

export default function LijstMakenPagina() {
  return (
    <CursistPoort functie="zelfmaken" pad="/mijn-oefeningen/maken">
      {(gebruiker) => <Maken gebruikerId={gebruiker.id} />}
    </CursistPoort>
  );
}
