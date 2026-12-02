"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Pause,
  RotateCcw,
  Settings2,
  Check,
  Plus,
  Trash2,
  Presentation,
} from "lucide-react";
import QRCode from "qrcode";
import { merkTint } from "@/lib/instellingen/kleur";
import { useMateriaal } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { isEigenMateriaal, isKlassikaal } from "@/lib/labels";
import { LeraarPoort } from "@/components/LeraarPoort";
import { Studietip } from "@/components/Studietip";
import { KLASOPDRACHTEN } from "@/lib/studietips";
import { FunctiePoort } from "@/components/FunctiePoort";
import { VolledigSchermKnop, useVolledigScherm } from "@/components/VolledigScherm";
import { useEigenBewaard } from "@/lib/eigenBewaard";
import type { EigenDigibord } from "@/lib/types";

/*
 * Eén scherm dat de hele les kan blijven staan: de lesdoelen, de opdracht van dit moment,
 * een klok en de code van de oefening.
 *
 * Rosenshine zet doelen vooraf en een zichtbare opdracht bij de kern van goed lesgeven;
 * hier hoeft de leraar daar niet telkens een dia voor te maken. Alles staat groot en
 * rustig, want dit hangt achteraan in de klas ook nog leesbaar te zijn.
 *
 * Het bord hangt aan het account van de leraar (zie eigenBewaard.ts): thuis klaargezet staat
 * het in de klas op het digibord, en wie de opdracht op zijn laptop of gsm aanpast, ziet ze
 * meteen vooraan veranderen.
 */

const OPSLAG = "openelab_digibord";

type Bordinhoud = EigenDigibord;

const LEEG: Bordinhoud = { doelen: [""], opdracht: "", oefeningId: "" };

function DigibordPaginaInhoud() {
  const { isLeraar, gebruiker } = useAuth();
  const { oefeningen, laden } = useMateriaal();

  // Wat je vorige les intypte, staat er nog: een lesdoel verandert niet elke dag.
  const bord = useEigenBewaard<Bordinhoud>("digibord", OPSLAG, LEEG);
  const inhoud: Bordinhoud = {
    doelen: Array.isArray(bord.waarde.doelen) && bord.waarde.doelen.length > 0 ? bord.waarde.doelen.slice(0, 5) : [""],
    opdracht: typeof bord.waarde.opdracht === "string" ? bord.waarde.opdracht : "",
    oefeningId: typeof bord.waarde.oefeningId === "string" ? bord.waarde.oefeningId : "",
  };
  const bewaar = bord.zet;
  const [instellen, setInstellen] = useState(true);
  const volScherm = useVolledigScherm();
  const [qr, setQr] = useState("");

  // Een klasopdracht zet de klok op haar tijd. De sleutel laat de klok opnieuw beginnen.
  const [klok, setKlok] = useState({ minuten: 5, sleutel: 0 });

  const deelbaar = useMemo(
    () => oefeningen.filter((ex) => !isKlassikaal(ex) && isEigenMateriaal(ex, gebruiker)),
    [oefeningen, gebruiker]
  );
  const gekozen = deelbaar.find((ex) => ex.id === inhoud.oefeningId);

  useEffect(() => {
    if (!gekozen) {
      setQr("");
      return;
    }
    QRCode.toDataURL(`${window.location.origin}/oefen/${gekozen.id}`, {
      width: 260,
      margin: 2,
      color: { dark: merkTint("900"), light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setQr(""));
  }, [gekozen]);

  if (laden) return <div className="h-64" aria-hidden />;

  if (!isLeraar) {
    return (
      <LeraarPoort uitleg="Het digibordscherm is voor vooraan in de klas. Als cursist oefen je met de code of QR-code die je van je leraar krijgt." />
    );
  }

  const doelen = inhoud.doelen.map((d) => d.trim()).filter(Boolean);

  return (
    <div className="space-y-5 u-fade">
      <div className="flex items-center justify-between gap-3 niet-afdrukken">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-merk-900 tracking-tight">
            Digibordscherm
          </h1>
          <p className="text-sm text-slate-600">
            Laat dit de hele les staan. Pas de opdracht aan wanneer je verder gaat
            {bord.opAccount && ", ook vanop je laptop of gsm: het bord volgt mee"}.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
        <VolledigSchermKnop
          actief={volScherm.actief}
          onClick={volScherm.wissel}
          className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-merk text-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5"
        />
        <button
          onClick={() => setInstellen(!instellen)}
          className="shrink-0 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-merk text-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5"
        >
          {instellen ? <Presentation className="w-4 h-4" /> : <Settings2 className="w-4 h-4" />}
          <span>{instellen ? "Toon alleen het bord" : "Aanpassen"}</span>
        </button>
        </div>
      </div>

      {/* Het bord zelf. Op volledig scherm alleen het bord, over het hele scherm. */}
      <div
        ref={volScherm.ref}
        className={`bg-merk-900 text-white p-6 sm:p-10 ${
          volScherm.actief
            ? "fixed inset-0 z-50 overflow-y-auto flex flex-col justify-center"
            : "rounded-3xl shadow-lg"
        }`}
      >
        {volScherm.actief && (
          <VolledigSchermKnop
            actief
            onClick={volScherm.sluit}
            className="absolute top-4 right-4 p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            alleenIcoon
          />
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 min-w-0">
            {doelen.length > 0 && (
              <section className="mb-8">
                <span className="text-xs uppercase font-bold tracking-widest text-white/70 block mb-3">
                  Vandaag leer je
                </span>
                <ul className="space-y-2">
                  {doelen.map((doel, i) => (
                    <li key={i} className="flex items-start gap-3 text-lg sm:text-2xl font-bold leading-snug">
                      <Check className="w-6 h-6 shrink-0 mt-1 text-merk-300" />
                      <span>{doel}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <span className="text-xs uppercase font-bold tracking-widest text-white/70 block mb-3">
                Nu
              </span>
              {inhoud.opdracht.trim() ? (
                <p className="text-2xl sm:text-4xl font-extrabold leading-snug">
                  {inhoud.opdracht}
                </p>
              ) : (
                <p className="text-lg text-white/60">
                  Typ hieronder wat de klas nu moet doen.
                </p>
              )}
            </section>
          </div>

          <div className="space-y-6">
            <Bordklok key={klok.sleutel} beginMinuten={klok.minuten} />

            {gekozen && (
              <div className="bg-white text-merk-900 rounded-2xl p-4 flex flex-col items-center text-center">
                <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 mb-2">
                  Oefening van deze les
                </span>
                {qr && <img src={qr} alt="QR-code van de oefening" className="w-36 h-36 rounded-lg" />}
                <span className="font-mono text-2xl font-black tracking-widest mt-2">
                  {gekozen.shareCode}
                </span>
                <span className="text-xs text-slate-500 mt-1 line-clamp-2">{gekozen.title}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Instellen */}
      {instellen && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 niet-afdrukken">
          <div>
            <span className="block text-sm font-bold text-slate-800 mb-1">Lesdoelen</span>
            <span className="block text-xs text-slate-500 mb-2">
              Wat leren je cursisten deze les? Eén doel per regel, kort geformuleerd.
            </span>
            <div className="space-y-2">
              {inhoud.doelen.map((doel, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    type="text"
                    value={doel}
                    onChange={(e) =>
                      bewaar({
                        ...inhoud,
                        doelen: inhoud.doelen.map((d, i) => (i === index ? e.target.value : d)),
                      })
                    }
                    placeholder="Bijvoorbeeld: je kan een afspraak maken bij de dokter"
                    aria-label={`Lesdoel ${index + 1}`}
                    maxLength={200}
                    className="flex-1 p-3 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
                  />
                  {inhoud.doelen.length > 1 && (
                    <button
                      onClick={() =>
                        bewaar({ ...inhoud, doelen: inhoud.doelen.filter((_, i) => i !== index) })
                      }
                      className="p-2.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                      aria-label={`Verwijder lesdoel ${index + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {inhoud.doelen.length < 5 && (
              <button
                onClick={() => bewaar({ ...inhoud, doelen: [...inhoud.doelen, ""] })}
                className="mt-2 w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-slate-600 hover:border-merk hover:text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nog een lesdoel</span>
              </button>
            )}
          </div>

          <Studietip plek="digibord" toon="toelichting" />

          <label className="block">
            <span className="block text-sm font-bold text-slate-800 mb-1">Wat doet de klas nu?</span>
            <span className="block text-xs text-slate-500 mb-2">
              Pas dit aan bij elke nieuwe opdracht. Het staat het grootst op het bord.
            </span>
            <input
              type="text"
              value={inhoud.opdracht}
              maxLength={500}
              onChange={(e) => bewaar({ ...inhoud, opdracht: e.target.value })}
              placeholder="Bijvoorbeeld: werk in duo's aan oefening 3"
              className="w-full p-3 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
            />
          </label>

          <div className="-mt-2">
            <span className="block text-xs text-slate-500 mb-2">
              Of kies een korte opdracht. De klok springt meteen op de juiste tijd.
            </span>
            <div className="flex flex-wrap gap-2">
              {KLASOPDRACHTEN.map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    bewaar({ ...inhoud, opdracht: o.opdracht });
                    setKlok((vorige) => ({ minuten: o.minuten, sleutel: vorige.sleutel + 1 }));
                  }}
                  aria-pressed={inhoud.opdracht === o.opdracht}
                  title={o.opdracht}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    inhoud.opdracht === o.opdracht
                      ? "bg-merk-800 text-white border-merk-800"
                      : "bg-white text-merk-900 border-merk/30 hover:bg-merk-50"
                  }`}
                >
                  {o.label} · {o.minuten} min
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="block text-sm font-bold text-slate-800 mb-1">
              Oefening om te delen <span className="font-normal text-slate-500">(mag leeg)</span>
            </span>
            <span className="block text-xs text-slate-500 mb-2">
              De QR-code en de code komen dan op het bord te staan.
            </span>
            <select
              value={inhoud.oefeningId}
              onChange={(e) => bewaar({ ...inhoud, oefeningId: e.target.value })}
              className="w-full p-2.5 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
            >
              <option value="">Geen oefening tonen</option>
              {deelbaar.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
            {deelbaar.length === 0 && (
              <span className="block text-xs text-slate-500 mt-2">
                Je hebt nog geen eigen oefening om te delen.{" "}
                <Link href="/maken" className="font-bold text-merk-900 hover:underline">
                  Maak er een
                </Link>
                .
              </span>
            )}
          </label>
        </div>
      )}
    </div>
  );
}

/** Grote klok voor op het bord: aftellen of gewoon laten lopen. */
function Bordklok({ beginMinuten = 5 }: { beginMinuten?: number }) {
  const [seconden, setSeconden] = useState(beginMinuten * 60);
  const [begin, setBegin] = useState(beginMinuten * 60);
  const [loopt, setLoopt] = useState(false);
  const tik = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!loopt) return;
    tik.current = setInterval(() => {
      setSeconden((vorige) => {
        if (vorige <= 1) {
          setLoopt(false);
          return 0;
        }
        return vorige - 1;
      });
    }, 1000);
    return () => {
      if (tik.current) clearInterval(tik.current);
    };
  }, [loopt]);

  const zet = (minuten: number) => {
    setBegin(minuten * 60);
    setSeconden(minuten * 60);
    setLoopt(false);
  };

  const minuten = Math.floor(seconden / 60);
  const rest = seconden % 60;
  const afgelopen = seconden === 0;

  return (
    <div className="bg-white/10 rounded-2xl p-4 text-center">
      <span className="text-[11px] font-bold uppercase tracking-widest text-white/70 block mb-2">
        Tijd
      </span>

      <p
        className={`font-mono text-5xl font-black tabular-nums mb-3 ${
          afgelopen ? "text-amber-300" : "text-white"
        }`}
        aria-live="polite"
      >
        {String(minuten).padStart(2, "0")}:{String(rest).padStart(2, "0")}
      </p>

      <div className="flex justify-center gap-2 mb-3">
        <button
          onClick={() => setLoopt(!loopt)}
          disabled={afgelopen}
          className="px-3 py-2 rounded-xl bg-white text-merk-900 hover:bg-white/90 disabled:opacity-50 font-bold text-xs transition-colors flex items-center gap-1.5"
        >
          {loopt ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{loopt ? "Pauze" : "Start"}</span>
        </button>
        <button
          onClick={() => {
            setSeconden(begin);
            setLoopt(false);
          }}
          className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Terug</span>
        </button>
      </div>

      <div className="flex justify-center gap-1.5">
        {[2, 5, 10, 15].map((m) => (
          <button
            key={m}
            onClick={() => zet(m)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              begin === m * 60 ? "bg-white text-merk-900" : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            {m}m
          </button>
        ))}
      </div>
    </div>
  );
}

export default function DigibordPagina() {
  return (
    <FunctiePoort functie="digibord">
      <DigibordPaginaInhoud />
    </FunctiePoort>
  );
}
