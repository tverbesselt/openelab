"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Folder, Search } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useMateriaal } from "@/lib/opslag";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { WERKVORMEN, inhoudSamenvatting, isEigenMateriaal, type Eigenaar } from "@/lib/labels";
import { KEUZE_SLEUTEL } from "@/lib/lti/keuze";
import { KNOP_VOL, Melding } from "@/components/Melding";

/*
 * Het keuzevenster van Deep Linking. De leraar koos in Moodle "Activiteit of bron toevoegen,
 * Open E-lab" en kiest hier een oefening of map. Open E-lab stuurt de keuze ondertekend terug
 * naar Moodle, dat er een activiteit van maakt die naar dit materiaal leidt.
 */

type Item = { soort: "oefening" | "map"; id: string };

const sleutelVan = (i: Item) => `${i.soort}:${i.id}`;

/** Leest `meerdere` uit het ondertekende verzoek. De server controleert het opnieuw. */
function magMeerdere(keuze: string): boolean {
  try {
    const deel = keuze.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(deel)).meerdere === true;
  } catch {
    return false;
  }
}

export default function LtiKiezen() {
  const { status, gebruiker, isLeraar } = useAuth();
  const { oefeningen, mappen, laden } = useMateriaal();
  const [keuze, setKeuze] = useState<string | null | undefined>(undefined);
  const [soort, setSoort] = useState<"oefening" | "map">("oefening");
  const [zoek, setZoek] = useState("");
  const [ookGedeeld, setOokGedeeld] = useState(false);
  const [gekozen, setGekozen] = useState<Item[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  useEffect(() => {
    setKeuze(sessionStorage.getItem(KEUZE_SLEUTEL));
  }, []);

  const meerdere = keuze ? magMeerdere(keuze) : false;
  const eigenaar: Eigenaar | null = gebruiker
    ? { id: gebruiker.id, naam: gebruiker.naam, adres: gebruiker.email.toLowerCase() }
    : null;

  const term = zoek.trim().toLowerCase();
  const zichtbareOefeningen = useMemo(
    () =>
      oefeningen
        .filter((ex) => ookGedeeld || term || isEigenMateriaal(ex, eigenaar))
        .filter((ex) => !term || ex.title.toLowerCase().includes(term))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    // eigenaar is elke render een nieuw object; de id volstaat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [oefeningen, ookGedeeld, term, gebruiker?.id]
  );
  const zichtbareMappen = useMemo(
    () =>
      mappen
        .filter((m) => !term || m.title.toLowerCase().includes(term))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [mappen, term]
  );

  if (status === "laden" || keuze === undefined) return <div className="h-64" aria-hidden />;

  if (!keuze) {
    return (
      <Melding titel="Open dit vanuit Moodle">
        Kies in je Moodle-cursus <strong>Activiteit of bron toevoegen</strong> en dan <strong>Open E-lab</strong>. Dan
        opent dit keuzevenster.
      </Melding>
    );
  }

  if (!isLeraar) {
    return <Melding titel="Alleen voor leraren">Alleen een leraar kan materiaal aan een cursus toevoegen.</Melding>;
  }

  const wissel = (item: Item) => {
    const s = sleutelVan(item);
    setGekozen((nu) =>
      nu.some((i) => sleutelVan(i) === s) ? nu.filter((i) => sleutelVan(i) !== s) : meerdere ? [...nu, item] : [item]
    );
  };
  const isGekozen = (item: Item) => gekozen.some((i) => sleutelVan(i) === sleutelVan(item));

  const voegToe = async () => {
    setBezig(true);
    setFout(null);
    try {
      const idToken = await getFirebaseAuth().currentUser?.getIdToken();
      const antwoord = await fetch("/api/lti/deeplink", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken ?? ""}` },
        body: JSON.stringify({ keuze, items: gekozen }),
      });
      const data = (await antwoord.json()) as { url?: string; jwt?: string; fout?: string };
      if (!antwoord.ok || !data.url || !data.jwt) throw new Error(data.fout ?? "Toevoegen lukte niet.");

      sessionStorage.removeItem(KEUZE_SLEUTEL);
      // Moodle verwacht een gewone formulierpost met het veld JWT.
      const formulier = document.createElement("form");
      formulier.method = "POST";
      formulier.action = data.url;
      const veld = document.createElement("input");
      veld.type = "hidden";
      veld.name = "JWT";
      veld.value = data.jwt;
      formulier.appendChild(veld);
      document.body.appendChild(formulier);
      formulier.submit();
    } catch (e) {
      setFout((e as Error).message || "Toevoegen lukte niet.");
      setBezig(false);
    }
  };

  const tabKlasse = (actief: boolean) =>
    `px-3 py-1.5 rounded-xl text-sm font-bold transition-colors ${
      actief ? "bg-merk-800 text-white" : "text-merk-900 hover:bg-slate-100"
    }`;

  const rij = (item: Item, titel: string, onder: string, icoon?: React.ReactNode) => {
    const aan = isGekozen(item);
    return (
      <li key={sleutelVan(item)}>
        <button
          type="button"
          onClick={() => wissel(item)}
          aria-pressed={aan}
          className={`w-full text-left flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
            aan ? "border-merk-800 bg-merk-50" : "border-slate-200 bg-white hover:border-merk"
          }`}
        >
          <span
            className={`w-5 h-5 shrink-0 flex items-center justify-center border ${meerdere ? "rounded-md" : "rounded-full"} ${
              aan ? "bg-merk-800 border-merk-800 text-white" : "border-slate-300"
            }`}
            aria-hidden
          >
            {aan && <Check className="w-3.5 h-3.5" />}
          </span>
          {icoon}
          <span className="min-w-0">
            <span className="block font-bold text-sm text-merk-900 line-clamp-1">{titel}</span>
            <span className="block text-xs text-slate-500 line-clamp-1">{onder}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 u-fade">
      <div>
        <h1 className="text-xl font-extrabold text-merk-900">Materiaal uit Open E-lab toevoegen</h1>
        <p className="text-sm text-slate-600">
          {meerdere
            ? "Kies een of meer oefeningen of mappen. Elk wordt een activiteit in je cursus."
            : "Kies een oefening of map. Ze wordt een activiteit in je cursus."}{" "}
          Je cursisten openen ze zonder extra aanmelding.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tabKlasse(soort === "oefening")} onClick={() => setSoort("oefening")}>
          Oefeningen
        </button>
        <button type="button" className={tabKlasse(soort === "map")} onClick={() => setSoort("map")}>
          Mijn mappen
        </button>
        <label className="ml-auto flex-1 min-w-[12rem] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
          <input
            type="search"
            value={zoek}
            onChange={(e) => setZoek(e.target.value)}
            placeholder="Zoek op titel"
            aria-label="Zoek op titel"
            className="w-full text-sm bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2"
          />
        </label>
      </div>

      {soort === "oefening" && (
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={ookGedeeld} onChange={(e) => setOokGedeeld(e.target.checked)} />
          Ook materiaal dat collega&apos;s met je deelden
        </label>
      )}

      {laden ? (
        <div className="h-40" aria-hidden />
      ) : soort === "oefening" ? (
        zichtbareOefeningen.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            {term ? "Geen oefening met die titel." : "Je hebt nog geen eigen oefeningen. Vink gedeeld materiaal aan of maak er een in Open E-lab."}
          </p>
        ) : (
          <ul className="space-y-2">
            {zichtbareOefeningen.map((ex) =>
              rij(
                { soort: "oefening", id: ex.id },
                ex.title,
                `${WERKVORMEN[ex.type].label} · ${inhoudSamenvatting(ex)}${isEigenMateriaal(ex, eigenaar) ? "" : ` · ${ex.creatorName}`}`
              )
            )}
          </ul>
        )
      ) : zichtbareMappen.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          {term ? "Geen map met die titel." : "Je hebt nog geen mappen."}
        </p>
      ) : (
        <ul className="space-y-2">
          {zichtbareMappen.map((m) =>
            rij(
              { soort: "map", id: m.id },
              m.title,
              `${m.exerciseIds.length} ${m.exerciseIds.length === 1 ? "oefening" : "oefeningen"}`,
              <Folder className="w-4 h-4 text-merk-800 shrink-0" aria-hidden />
            )
          )}
        </ul>
      )}

      {fout && (
        <p className="text-sm text-red-700 bg-red-50 rounded-xl px-4 py-3" role="alert">
          {fout}
        </p>
      )}

      <div className="sticky bottom-0 bg-white/90 backdrop-blur-md py-3 border-t border-slate-200 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          {gekozen.length === 0 ? "Nog niets gekozen." : `${gekozen.length} gekozen.`}
        </p>
        <button type="button" onClick={voegToe} disabled={gekozen.length === 0 || bezig} className={`${KNOP_VOL} disabled:opacity-50`}>
          {bezig ? "Bezig ..." : "Toevoegen aan je cursus"}
        </button>
      </div>
    </div>
  );
}
