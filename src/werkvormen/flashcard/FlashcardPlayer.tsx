"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FlashcardItem, DidacticConfig } from "@/lib/types";
import { spraakBeschikbaar, spreekUit, zwijg, STANDAARD_TAAL } from "@/lib/spraak";
import type { Zelfoordeel } from "@/lib/herhalen";
import { andereJuiste } from "@/lib/betekenissen";
import {
  RotateCw,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  ArrowRight,
  ArrowLeftRight,
} from "lucide-react";
import { Voortgang } from "@/werkvormen/gedeeld/Voortgang";
import { Bronvermelding } from "@/werkvormen/gedeeld/VraagMedia";

interface FlashcardPlayerProps {
  cards: FlashcardItem[];
  didacticConfig?: DidacticConfig;
  onComplete?: (masteredCount: number) => void;
  /**
   * Wordt geroepen bij elk zelfoordeel. Daarmee plant de oefenpagina wanneer deze kaart
   * weer aan de beurt is, zodat de cursist thuis gespreid kan herhalen.
   */
  onBeoordeeld?: (kaartId: string, oordeel: Zelfoordeel) => void;
  /**
   * Wat er staat als de ronde rond is. De oefenpagina zegt "stop gerust, morgen weet je
   * meer", de herhaalpagina "wat je niet wist komt morgen terug".
   */
  naRonde?: string;
  /**
   * De taal van elke kant, per kaart. Voor de herhaalpagina, waar kaarten uit verschillende
   * oefeningen door elkaar staan. Ontbreekt: de talen uit didacticConfig gelden voor alle kaarten.
   */
  talenVan?: (kaartId: string) => { voorkant: string; achterkant: string } | undefined;
}

const ALS_ZELFOORDEEL: Record<"mastered" | "review" | "failed", Zelfoordeel> = {
  mastered: "wist",
  review: "twijfel",
  failed: "niet",
};

export function FlashcardPlayer({
  cards,
  didacticConfig,
  onComplete,
  onBeoordeeld,
  naRonde = "Stop hier gerust. Morgen weet je meer dan nu: je brein werkt door terwijl je slaapt.",
  talenVan,
}: FlashcardPlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Drie stapels volgens het Leitner-principe: gewist, twijfel, niet geweten.
  const [masteredIds, setMasteredIds] = useState<string[]>([]);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [activeQueue, setActiveQueue] = useState<FlashcardItem[]>(cards);
  const [isCompleted, setIsCompleted] = useState(false);

  /*
    Andersom: de betekenis vooraan, het woord als antwoord. Wie een woord in twee richtingen
    kent, kent het echt (Studeren met succes, studeerkaart 1). De herhaalplanning blijft per
    kaart, in welke richting je ook oefent.
  */
  /*
    De leraar kiest in welke richting de kaarten starten. "Andersom" is daarna altijd de
    andere richting dan die start, zodat de knoppen voor de cursist blijven kloppen.
  */
  const startAndersom = didacticConfig?.betekenisEerst === true;
  const [andersom, setAndersom] = useState(startAndersom);
  const gedraaid = andersom !== startAndersom;

  /* Vanzelf voorlezen: de leraar zet het klaar, de cursist kan het omzetten. */
  const [spreekVanzelf, setSpreekVanzelf] = useState(didacticConfig?.spreekVanzelf === true);

  const currentCard = activeQueue[currentIndex];

  /*
    Elke kant heeft haar eigen taal. De voorkant is het woord dat de cursist leert, de
    achterkant de betekenis: meestal Nederlands, maar bij een lijst Engels-Engels (vraag en
    antwoord, onregelmatige werkwoorden) ook Engels. Anders leest een Nederlandse stem een
    Engels woord voor.
  */
  const eigenTalen = currentCard ? talenVan?.(currentCard.id) : undefined;
  const taal = eigenTalen?.voorkant ?? didacticConfig?.spraakTaal ?? STANDAARD_TAAL;
  const betekenisTaal =
    eigenTalen?.achterkant ?? didacticConfig?.betekenisTaal ?? STANDAARD_TAAL;
  const taalVan = (achterkant: boolean) => (achterkant ? betekenisTaal : taal);
  const speel = (tekst: string, achterkant: boolean) => {
    spreekUit(tekst, taalVan(achterkant));
  };

  /** Welke kant van de kaart nu zichtbaar is, rekening houdend met de richting. */
  const toontAchterkant = isFlipped !== andersom;

  /*
    Twee kaarten met dezelfde vraag: "aangezien" staat bij puisque, maar ook bij vu que en
    comme. Wie aan een van die andere dacht, zat niet fout. De antwoordkant toont ze erbij,
    zodat de cursist eerlijk kan oordelen.
  */
  const ookJuist = useMemo(() => {
    if (!currentCard) return [];
    const vraag = (k: FlashcardItem) => (andersom ? k.back : k.front);
    const antwoord = (k: FlashcardItem) => (andersom ? k.front : k.back);
    // Een kaart met alleen een foto heeft geen tekst om hier te tonen.
    return andereJuiste(currentCard, cards, vraag, antwoord).map(antwoord).filter(Boolean).slice(0, 4);
  }, [currentCard, cards, andersom]);

  /*
    Elke kant klinkt zodra ze verschijnt. Een browser laat pas geluid toe na een eerste klik
    op de pagina: de allereerste kaart kan dus stil blijven tot de cursist iets aanraakt.
  */
  const zichtbareTekst = currentCard ? (toontAchterkant ? currentCard.back : currentCard.front) : "";
  /*
    De foto hoort bij de betekenis en staat dus op de achterkant, met of zonder tekst erbij.
    Alleen een herhaalkaart uit een quizvraag heeft er een op de voorkant.
  */
  const zichtbaarBeeld = toontAchterkant ? currentCard?.beeld : currentCard?.beeldVoor;
  useEffect(() => {
    if (!spreekVanzelf || isCompleted || !zichtbareTekst) return;
    spreekUit(zichtbareTekst, toontAchterkant ? betekenisTaal : taal);
  }, [spreekVanzelf, isCompleted, zichtbareTekst, toontAchterkant, taal, betekenisTaal, currentCard?.id]);

  useEffect(() => zwijg, []);

  const beoordeel = (oordeel: "mastered" | "review" | "failed") => {
    if (!currentCard) return;

    onBeoordeeld?.(currentCard.id, ALS_ZELFOORDEEL[oordeel]);

    if (oordeel === "mastered") setMasteredIds((prev) => [...prev, currentCard.id]);
    else if (oordeel === "review") setReviewIds((prev) => [...prev, currentCard.id]);
    else setFailedIds((prev) => [...prev, currentCard.id]);

    setIsFlipped(false);

    if (currentIndex + 1 < activeQueue.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsCompleted(true);
      onComplete?.(masteredIds.length + (oordeel === "mastered" ? 1 : 0));
    }
  };

  const herhaalMoeilijke = () => {
    const moeilijk = cards.filter((c) => failedIds.includes(c.id) || reviewIds.includes(c.id));
    if (moeilijk.length === 0) return;
    setActiveQueue(moeilijk);
    setCurrentIndex(0);
    setFailedIds([]);
    setReviewIds([]);
    setIsCompleted(false);
    setIsFlipped(false);
  };

  const draaiRichting = () => {
    setAndersom((vorige) => !vorige);
    setIsFlipped(false);
  };

  const oefenAndersom = () => {
    setAndersom(!startAndersom);
    beginOpnieuw();
  };

  const beginOpnieuw = () => {
    setActiveQueue(cards);
    setCurrentIndex(0);
    setMasteredIds([]);
    setReviewIds([]);
    setFailedIds([]);
    setIsCompleted(false);
    setIsFlipped(false);
  };

  if (isCompleted) {
    const teHerhalen = failedIds.length + reviewIds.length;

    return (
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 text-center max-w-lg mx-auto u-pop">
        <CheckCircle2 className="w-10 h-10 text-merk mx-auto mb-3" />
        <h3 className="text-xl font-extrabold text-merk-900 mb-1">Je bent rond</h3>
        <p className="text-sm text-slate-600 mb-6">
          Je hebt alle {cards.length} kaarten doorgenomen. {naRonde}
        </p>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <Stapel
            aantal={masteredIds.length}
            label="Wist ik"
            kleur="bg-emerald-50 text-emerald-800"
          />
          <Stapel aantal={reviewIds.length} label="Twijfel" kleur="bg-amber-50 text-amber-800" />
          <Stapel
            aantal={failedIds.length}
            label="Niet geweten"
            kleur="bg-rose-50 text-rose-800"
          />
        </div>

        {teHerhalen > 0 && (
          <button
            onClick={herhaalMoeilijke}
            className="w-full py-3 mb-3 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Herhaal de {teHerhalen} moeilijke kaarten</span>
          </button>
        )}

        {!gedraaid && (
          <button
            onClick={oefenAndersom}
            className="w-full py-2.5 mb-3 rounded-xl bg-merk-50 hover:bg-merk/20 text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Oefen dezelfde kaarten andersom</span>
          </button>
        )}

        <button
          onClick={beginOpnieuw}
          className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition-colors"
        >
          Begin opnieuw met alle kaarten
        </button>

        {!gedraaid && (
          <p className="mt-4 text-xs text-slate-500">
            Ook andersom? Wie een woord in twee richtingen kent, kent het echt.
          </p>
        )}
      </div>
    );
  }

  if (!currentCard) return null;

  const voortgang = Math.round(((currentIndex + 1) / activeQueue.length) * 100);

  return (
    <div className="max-w-md mx-auto">

      <Voortgang
        label={`Kaart ${currentIndex + 1} van ${activeQueue.length}`}
        percentage={voortgang}
      />

      {/* Richting: gewoon of andersom */}
      <div className="flex flex-wrap justify-end gap-1 -mt-3 mb-3">
        {spraakBeschikbaar() && (
          <button
            onClick={() => {
              if (spreekVanzelf) zwijg();
              setSpreekVanzelf(!spreekVanzelf);
            }}
            aria-pressed={spreekVanzelf}
            title="Hoor elke kaart zodra ze verschijnt."
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              spreekVanzelf
                ? "bg-merk-50 text-merk-900"
                : "text-slate-500 hover:text-merk-900 hover:bg-slate-100"
            }`}
          >
            {spreekVanzelf ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{spreekVanzelf ? "Leest vanzelf voor" : "Vanzelf voorlezen"}</span>
          </button>
        )}
        <button
          onClick={draaiRichting}
          aria-pressed={gedraaid}
          title="Wie een woord in twee richtingen kent, kent het echt."
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            gedraaid
              ? "bg-merk-50 text-merk-900"
              : "text-slate-500 hover:text-merk-900 hover:bg-slate-100"
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>{gedraaid ? "Terug naar de gewone richting" : "Andersom oefenen"}</span>
        </button>
      </div>

      {/* Kaart die je omdraait */}
      <div
        role="button"
        tabIndex={0}
        aria-label={isFlipped ? "Draai terug naar de vraag" : "Toon het antwoord"}
        onClick={() => setIsFlipped(!isFlipped)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsFlipped(!isFlipped);
          }
        }}
        className="w-full min-h-80 rounded-2xl bg-white border border-slate-200 hover:border-merk cursor-pointer transition-colors relative flex flex-col justify-between p-6 text-center select-none"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">
            {isFlipped ? "Antwoord" : "Vraag"}
          </span>
          {spraakBeschikbaar() && zichtbareTekst && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                speel(zichtbareTekst, toontAchterkant);
              }}
              className="p-2 rounded-lg text-merk hover:bg-merk-50 transition-colors"
              title="Luister naar de uitspraak"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex-1 flex flex-col items-center justify-center px-4 py-3">
          {zichtbaarBeeld && (
            <figure className={zichtbareTekst ? "mb-3" : ""}>
              <img
                src={zichtbaarBeeld.url}
                alt={zichtbaarBeeld.alt || (zichtbareTekst ? "" : "Foto bij dit begrip")}
                className="block mx-auto max-h-44 w-auto max-w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
              />
              {zichtbaarBeeld.bron && (
                // Een klik op de bron mag de kaart niet omdraaien.
                <figcaption
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="mt-1 text-[10px] text-slate-500"
                >
                  <Bronvermelding bron={zichtbaarBeeld.bron} />
                </figcaption>
              )}
            </figure>
          )}
          {zichtbareTekst && (
            <p className="text-3xl font-extrabold text-merk-900 tracking-tight">
              {zichtbareTekst}
            </p>
          )}
          {isFlipped && ookJuist.length > 0 && (
            <p className="text-sm text-slate-700 mt-3">
              Ook juist in deze lijst:{" "}
              <strong lang={taalVan(toontAchterkant)}>{ookJuist.join(" · ")}</strong>
            </p>
          )}
          {isFlipped && currentCard.exampleSentence && (
            <p className="text-sm text-slate-600 bg-slate-50 px-3 py-2 rounded-xl mt-4">
              {currentCard.exampleSentence}
            </p>
          )}
        </div>

        <span className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <RotateCw className="w-3.5 h-3.5" />
          {isFlipped ? "Klik om terug te draaien" : "Klik om het antwoord te tonen"}
        </span>
      </div>

      {/* Zelfbeoordeling */}
      <div className="mt-6">
        <p className="text-sm text-center text-slate-600 mb-3">
          {isFlipped
            ? "Wist je dit antwoord? Twijfel je, kies dan twijfel. Eerlijk inschatten helpt je meer."
            : "Bedenk eerst zelf het antwoord. Draai daarna pas om. Zo haal je het uit je geheugen, en dat is wat blijft hangen."}
        </p>

        {isFlipped ? (
          <div className="grid grid-cols-3 gap-3 u-rise">
            <Oordeel
              onClick={() => beoordeel("failed")}
              icon={XCircle}
              label="Niet geweten"
              kleur="bg-rose-50 hover:bg-rose-100 text-rose-800"
            />
            <Oordeel
              onClick={() => beoordeel("review")}
              icon={AlertCircle}
              label="Twijfel"
              kleur="bg-amber-50 hover:bg-amber-100 text-amber-800"
            />
            <Oordeel
              onClick={() => beoordeel("mastered")}
              icon={CheckCircle2}
              label="Wist ik"
              kleur="bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
            />
          </div>
        ) : (
          <button
            onClick={() => setIsFlipped(true)}
            className="w-full py-3 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <span>Toon het antwoord</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function Stapel({ aantal, label, kleur }: { aantal: number; label: string; kleur: string }) {
  return (
    <div className={`p-3 rounded-xl ${kleur}`}>
      <span className="text-xl font-extrabold block">{aantal}</span>
      <span className="text-xs font-semibold">{label}</span>
    </div>
  );
}

function Oordeel({
  onClick,
  icon: Icon,
  label,
  kleur,
}: {
  onClick: () => void;
  icon: React.ElementType;
  label: string;
  kleur: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`py-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-colors ${kleur}`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </button>
  );
}
