"use client";

import React from "react";
import Link from "next/link";
import { useAuth, type Gebruiker } from "@/lib/auth/AuthProvider";
import { FunctiePoort } from "@/components/FunctiePoort";
import { KNOP_VOL, Melding } from "@/components/Melding";
import { onthoudTerugNaAanmelden } from "@/lib/mijnOefeningen";
import type { FunctieId } from "@/lib/instellingen/functies";

/*
 * Een pagina die alleen een aangemelde cursist gebruikt, en alleen als de functie aan staat.
 * Wie niet aangemeld is, krijgt de weg naar aanmelden en komt daarna hier terug.
 */
export function CursistPoort({
  functie,
  pad,
  children,
}: {
  functie: FunctieId;
  /** Het adres van deze pagina, om na het aanmelden terug te keren. */
  pad: string;
  children: (gebruiker: Gebruiker) => React.ReactNode;
}) {
  return (
    <FunctiePoort functie={functie}>
      <Binnen pad={pad}>{children}</Binnen>
    </FunctiePoort>
  );
}

function Binnen({ pad, children }: { pad: string; children: (gebruiker: Gebruiker) => React.ReactNode }) {
  const { status, gebruiker, isLeraar } = useAuth();

  if (status === "laden") return <div className="h-64" aria-hidden />;

  if (!gebruiker) {
    return (
      <div className="max-w-sm mx-auto text-center py-20 u-fade">
        <h1 className="text-xl font-extrabold text-merk-900 mb-2">Meld je eerst aan</h1>
        <p className="text-sm text-slate-600 mb-5">
          Je eigen lijsten hangen aan je schoolaccount. Zo vind je ze terug op elk toestel, en ziet
          niemand anders ze.
        </p>
        <Link href="/aanmelden" onClick={() => onthoudTerugNaAanmelden(pad)} className={KNOP_VOL}>
          Aanmelden
        </Link>
      </div>
    );
  }

  if (isLeraar) {
    return (
      <Melding titel="Dit is een pagina voor cursisten" terug={{ href: "/maken", label: "Naar Nieuw" }}>
        Cursisten maken hier een eigen lijst om mee te oefenen. Als leraar maak je materiaal bij Nieuw.
      </Melding>
    );
  }

  return <>{children(gebruiker)}</>;
}
