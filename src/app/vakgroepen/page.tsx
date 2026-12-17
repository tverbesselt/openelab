"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut, Pencil, Plus, Trash2, UserPlus, Users, X, Check } from "lucide-react";
import { opslag, opslagGedeeld, useMateriaal } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { bepaalRol } from "@/lib/auth/account";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { LeraarPoort } from "@/components/LeraarPoort";
import type { Vakgroep } from "@/lib/types";

/*
 * Vakgroepen: collega's die materiaal onder elkaar delen zonder dat heel de school het ziet.
 *
 * Elke leraar maakt een vakgroep en voegt collega's toe met hun aanmeldadres. Wat een lid
 * met de groep deelt, vinden de andere leden in hun bibliotheek; ze kunnen het bekijken en
 * er een eigen kopie van maken. Aanpassen blijft bij wie het maakte.
 */

/** De regels laten niet meer leden toe. */
const MAX_LEDEN = 60;

const veld =
  "px-3 py-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 placeholder-slate-500 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none";

export default function VakgroepenPagina() {
  const { status, gebruiker, isLeraar, isBeheerder } = useAuth();
  const { vakgroepen, setVakgroepen, oefeningen, laden } = useMateriaal();
  const [naam, setNaam] = useState("");
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ soort: "ok" | "fout"; tekst: string } | null>(null);

  if (status === "laden") return <div className="h-64" aria-hidden />;
  if (!isLeraar || !gebruiker) {
    return <LeraarPoort uitleg="Vakgroepen zijn er voor leraren." />;
  }

  const ik = gebruiker.email.toLowerCase();
  const ok = (tekst: string) => setMelding({ soort: "ok", tekst });
  const mislukt = (wat: string) =>
    setMelding({ soort: "fout", tekst: `${wat} is niet gelukt. Kijk je verbinding na en probeer opnieuw.` });
  const toon = (lijst: Vakgroep[]) => setVakgroepen([...lijst].sort((a, b) => a.naam.localeCompare(b.naam, "nl")));

  const maak = async (e: React.FormEvent) => {
    e.preventDefault();
    const titel = naam.trim();
    if (!titel || bezig) return;
    const nieuw: Vakgroep = {
      id: `groep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      naam: titel,
      leden: [ik],
      creatorId: gebruiker.id,
      creatorName: gebruiker.naam,
      createdAt: new Date().toISOString(),
    };
    setBezig(true);
    try {
      await opslag.maakVakgroep(nieuw);
      toon([...vakgroepen, nieuw]);
      setNaam("");
      ok(`Vakgroep ${titel} is gemaakt. Voeg nu je collega's toe.`);
    } catch {
      mislukt("De vakgroep maken");
    } finally {
      setBezig(false);
    }
  };

  const wijzig = async (groep: Vakgroep, wijziging: Partial<Pick<Vakgroep, "naam" | "leden">>, gelukt: string) => {
    setBezig(true);
    try {
      await opslag.wijzigVakgroep(groep.id, wijziging);
      toon(vakgroepen.map((g) => (g.id === groep.id ? { ...g, ...wijziging } : g)));
      ok(gelukt);
      return true;
    } catch {
      mislukt("Bewaren");
      return false;
    } finally {
      setBezig(false);
    }
  };

  const verlaat = async (groep: Vakgroep) => {
    if (!confirm(`Uit vakgroep ${groep.naam} stappen?\n\nJe ziet het materiaal van de groep dan niet meer. Wat jij zelf deelde, blijft bij jouw materiaal staan.`)) return;
    setBezig(true);
    try {
      await opslag.verlaatVakgroep(groep.id, ik);
      toon(vakgroepen.filter((g) => g.id !== groep.id));
      ok(`Je zit niet meer in vakgroep ${groep.naam}.`);
    } catch {
      mislukt("Uit de groep stappen");
    } finally {
      setBezig(false);
    }
  };

  const verwijder = async (groep: Vakgroep) => {
    if (
      !confirm(
        `Vakgroep ${groep.naam} verwijderen?\n\nWat met de groep gedeeld was, blijft bij wie het maakte, maar de andere leden zien het niet meer. Dit kan je niet terugdraaien.`
      )
    ) {
      return;
    }
    setBezig(true);
    try {
      await opslag.verwijderVakgroep(groep.id);
      toon(vakgroepen.filter((g) => g.id !== groep.id));
      ok(`Vakgroep ${groep.naam} is verwijderd.`);
    } catch {
      mislukt("Verwijderen");
    } finally {
      setBezig(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 u-fade">
      <Link
        href="/bibliotheek"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Bibliotheek</span>
      </Link>

      <header>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-merk-900 tracking-tight mb-1">Vakgroepen</h1>
        <p className="text-sm text-slate-600">
          Deel materiaal met je vakcollega&apos;s zonder dat de hele school het ziet. Wat
          je met een vakgroep deelt, vinden alleen de leden in hun bibliotheek. Ze kunnen het
          bekijken en er een eigen kopie van maken.
        </p>
      </header>

      {!opslagGedeeld && (
        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Demomodus: vakgroepen blijven alleen in deze browser bewaard.
        </p>
      )}

      {melding && (
        <p
          role={melding.soort === "fout" ? "alert" : "status"}
          className={`text-xs font-semibold rounded-xl px-4 py-3 border ${
            melding.soort === "fout"
              ? "text-rose-800 bg-rose-50 border-rose-200"
              : "text-emerald-800 bg-emerald-50 border-emerald-200"
          }`}
        >
          {melding.tekst}
        </p>
      )}

      {laden ? (
        <div className="h-32" aria-hidden />
      ) : vakgroepen.length === 0 ? (
        <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-2xl p-8 text-center">
          Je zit nog in geen vakgroep. Maak er hieronder een, of vraag een collega om je toe te
          voegen aan de zijne.
        </p>
      ) : (
        <div className="space-y-4">
          {vakgroepen.map((groep) => (
            <Groep
              key={groep.id}
              groep={groep}
              ik={ik}
              magBeheren={groep.creatorId === gebruiker.id || isBeheerder}
              isMaker={groep.creatorId === gebruiker.id}
              aantalGedeeld={oefeningen.filter((ex) => ex.visibility === "groep" && ex.groepId === groep.id).length}
              bezig={bezig}
              onWijzig={(wijziging, gelukt) => wijzig(groep, wijziging, gelukt)}
              onVerlaat={() => verlaat(groep)}
              onVerwijder={() => verwijder(groep)}
              onFout={(tekst) => setMelding({ soort: "fout", tekst })}
            />
          ))}
        </div>
      )}

      <form onSubmit={maak} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
        <label htmlFor="nieuwe-groep" className="block text-sm font-bold text-slate-800">
          Nieuwe vakgroep
        </label>
        <div className="flex gap-2">
          <input
            id="nieuwe-groep"
            type="text"
            value={naam}
            onChange={(e) => setNaam(e.target.value)}
            maxLength={80}
            placeholder="Bijvoorbeeld: Frans, NT2 richtgraad 1, boekhouden"
            className={`flex-1 min-w-0 ${veld}`}
          />
          <button
            type="submit"
            disabled={bezig || !naam.trim()}
            className="px-4 py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-40 text-white font-bold text-sm transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Maak</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function Groep({
  groep,
  ik,
  magBeheren,
  isMaker,
  aantalGedeeld,
  bezig,
  onWijzig,
  onVerlaat,
  onVerwijder,
  onFout,
}: {
  groep: Vakgroep;
  ik: string;
  /** De maker, of een beheerder: de naam en de leden aanpassen, de groep verwijderen. */
  magBeheren: boolean;
  isMaker: boolean;
  aantalGedeeld: number;
  bezig: boolean;
  onWijzig: (wijziging: Partial<Pick<Vakgroep, "naam" | "leden">>, gelukt: string) => Promise<boolean>;
  onVerlaat: () => void;
  onVerwijder: () => void;
  onFout: (tekst: string) => void;
}) {
  const { instellingen } = useInstellingen();
  // Het domein waarop leraren zich aanmelden, zoals de beheerder het instelde.
  const leraarDomein = instellingen.toegang.leraarDomeinen[0] ?? "school.be";
  const [adres, setAdres] = useState("");
  const [nieuweNaam, setNieuweNaam] = useState<string | null>(null);

  const voegToe = async (e: React.FormEvent) => {
    e.preventDefault();
    const nieuw = adres.trim().toLowerCase();
    // Zonder ingestelde domeinen (demomodus) volstaat een adres dat op een adres lijkt.
    const isLeraarAdres =
      instellingen.toegang.leraarDomeinen.length > 0
        ? bepaalRol(nieuw, instellingen.toegang) === "leraar"
        : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nieuw);
    if (!isLeraarAdres) {
      onFout(`Geef het adres waarmee je collega zich als leraar aanmeldt, zoals naam@${leraarDomein}.`);
      return;
    }
    if (groep.leden.includes(nieuw)) {
      onFout(`${nieuw} zit al in deze vakgroep.`);
      return;
    }
    if (groep.leden.length >= MAX_LEDEN) {
      onFout(`Een vakgroep telt hoogstens ${MAX_LEDEN} leden.`);
      return;
    }
    const gelukt = await onWijzig(
      { leden: [...groep.leden, nieuw] },
      `${nieuw} zit nu in vakgroep ${groep.naam} en vindt het gedeelde materiaal in de bibliotheek.`
    );
    if (gelukt) setAdres("");
  };

  const haalWeg = (lid: string) => {
    if (!confirm(`${lid} uit vakgroep ${groep.naam} halen?\n\nDie collega ziet het materiaal van de groep dan niet meer.`)) return;
    void onWijzig({ leden: groep.leden.filter((l) => l !== lid) }, `${lid} zit niet meer in vakgroep ${groep.naam}.`);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-9 h-9 shrink-0 rounded-xl bg-merk-50 text-merk-900 flex items-center justify-center border border-merk/20">
          <Users className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          {nieuweNaam !== null ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const titel = nieuweNaam.trim();
                if (titel && titel !== groep.naam) await onWijzig({ naam: titel }, `De vakgroep heet nu ${titel}.`);
                setNieuweNaam(null);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={nieuweNaam}
                onChange={(e) => setNieuweNaam(e.target.value)}
                aria-label="Naam van de vakgroep"
                maxLength={80}
                autoFocus
                className={`flex-1 min-w-0 ${veld}`}
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white transition-colors"
                aria-label="Naam bewaren"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setNieuweNaam(null)}
                className="px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Annuleer"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <h2 className="font-extrabold text-lg text-merk-900 leading-tight flex items-center gap-1.5">
              <span className="truncate">{groep.naam}</span>
              {magBeheren && (
                <button
                  onClick={() => setNieuweNaam(groep.naam)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors shrink-0"
                  title="Naam aanpassen"
                  aria-label={`Naam van vakgroep ${groep.naam} aanpassen`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </h2>
          )}
          <p className="text-xs text-slate-500 mt-0.5">
            {groep.leden.length} {groep.leden.length === 1 ? "lid" : "leden"} · gemaakt door{" "}
            {isMaker ? "jou" : groep.creatorName} ·{" "}
            <Link href="/bibliotheek" className="font-bold text-merk-900 hover:underline">
              {aantalGedeeld} {aantalGedeeld === 1 ? "oefening" : "oefeningen"} gedeeld
            </Link>
          </p>
        </div>

        {magBeheren ? (
          <button
            onClick={onVerwijder}
            disabled={bezig}
            className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition-colors shrink-0"
            title="Vakgroep verwijderen"
            aria-label={`Vakgroep ${groep.naam} verwijderen`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
        {groep.leden.map((lid) => (
          <li key={lid} className="flex items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1 text-sm text-slate-800 truncate">
              {lid}
              {lid === ik && <span className="text-slate-500"> (jij)</span>}
            </span>
            {magBeheren && lid !== ik && (
              <button
                onClick={() => haalWeg(lid)}
                disabled={bezig}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-50 transition-colors"
                title="Uit de vakgroep halen"
                aria-label={`${lid} uit vakgroep ${groep.naam} halen`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {magBeheren ? (
        <form onSubmit={voegToe} className="mt-3 flex gap-2">
          <input
            type="email"
            value={adres}
            onChange={(e) => setAdres(e.target.value)}
            aria-label={`Aanmeldadres van een collega voor vakgroep ${groep.naam}`}
            placeholder={`naam@${leraarDomein}`}
            className={`flex-1 min-w-0 ${veld}`}
          />
          <button
            type="submit"
            disabled={bezig || !adres.trim()}
            className="px-3 py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-40 text-white font-bold text-xs transition-colors flex items-center gap-1.5 shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Voeg toe</span>
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-slate-500">
          {groep.creatorName} beheert wie in deze vakgroep zit.
        </p>
      )}

      {!isMaker && groep.leden.includes(ik) && (
        <button
          onClick={onVerlaat}
          disabled={bezig}
          className="mt-3 text-xs font-bold text-slate-600 hover:text-rose-700 flex items-center gap-1.5 disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          Uit deze vakgroep stappen
        </button>
      )}
    </section>
  );
}
