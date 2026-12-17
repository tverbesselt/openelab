"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BookMarked, Share2, CalendarClock, CalendarPlus, Printer, Trophy, Presentation, Pencil } from "lucide-react";
import { opslag, useOefening } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Herhaling } from "@/lib/types";
import { WERKVORMEN, inhoudSamenvatting, isKlassikaal, magMateriaalBeheren } from "@/lib/labels";
import { kanAanpassen, klassikaleStart } from "@/werkvormen/register";
import { plan, sleutel, datumInWoorden, type Zelfoordeel } from "@/lib/herhalen";
import { herhaalbareIds, planNaQuiz, planVoorMorgen } from "@/lib/herhaalkaarten";
import { WerkvormLeraar, WerkvormSpeler } from "@/werkvormen/Weergave";
import { ShareModal } from "@/components/ShareModal";
import { Studietip } from "@/components/Studietip";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { Uitgeschakeld } from "@/components/FunctiePoort";
import { GeenVerbinding, Melding } from "@/components/Melding";
import { VOLSCHERM_KLASSE, VolledigSchermKnop, useVolledigScherm } from "@/components/VolledigScherm";
import { onthoudTerugNaAanmelden } from "@/lib/mijnOefeningen";
import { adresBuitenIframe, useIngesloten, useLandingVanuitMoodle } from "@/lib/inbed";
import { PuntenAanbieder } from "@/werkvormen/gedeeld/Punten";
import { usePuntenVoor } from "@/werkvormen/gedeeld/usePuntenVoor";

export default function OefenPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { gebruiker, isLeraar, isBeheerder } = useAuth();
  const { isAan, magMeedoen, geladen: instellingenGeladen } = useInstellingen();

  const { data: exercise, laden, fout } = useOefening(id);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const gebruikerId = gebruiker?.id;
  const [volgendeKeer, setVolgendeKeer] = useState<string | null>(null);
  /** Hoeveel vragen er net in de herhaalplanning kwamen; null zolang er niets gebeurde. */
  const [ingepland, setIngepland] = useState<number | null>(null);
  const herhalenAan = isAan("herhalen");
  // De speler alleen op het scherm: rustiger oefenen, of groot op het digibord.
  const volScherm = useVolledigScherm();
  // Ingesloten in Moodle: aanmelden lukt niet in het iframe, wel in een eigen tabblad.
  const ingesloten = useIngesloten();
  // Rechtstreeks vanuit een Moodle-activiteit geopend? Dan geen "Terug": dat verlaat de activiteit.
  const vanuitMoodle = useLandingVanuitMoodle(`/oefen/${id}`);
  // Op punten: welke score telt, en naar Moodle als de cursist uit een activiteit komt.
  const punten = usePuntenVoor(exercise, isAan("punten"));

  /*
   * Mijn oefeningen: een aangemelde cursist vindt deze oefening later terug zonder code.
   * Eén keer per bezoek, en pas als zeker is dat de beheerder het niet uitzette.
   */
  const mijnAan = gebruiker?.rol === "cursist" && instellingenGeladen && isAan("mijnoefeningen");
  const [opPlank, setOpPlank] = useState(false);
  const gemeld = useRef<string | null>(null);
  const opent = !!exercise && !exercise.verwijderdOp && magMeedoen(exercise.type);
  const titel = exercise?.title;
  const type = exercise?.type;

  useEffect(() => {
    if (!mijnAan || !opent || !gebruikerId || !titel || !type || gemeld.current === id) return;
    gemeld.current = id;
    opslag
      .meldGeopend(gebruikerId, { id, title: titel, type })
      .then(() => setOpPlank(true))
      .catch(() => {
        // Lukt het niet, dan oefent de cursist gewoon verder; alleen het terugvinden valt weg.
      });
  }, [mijnAan, opent, gebruikerId, id, titel, type]);

  /*
   * De herhaalplanning van deze persoon, één keer opgehaald. Elk zelfoordeel werkt ze
   * hier bij, zodat de kaart op het juiste moment terugkomt (gespreid herhalen).
   */
  const planning = useRef<Map<string, Herhaling>>(new Map());

  useEffect(() => {
    if (!gebruikerId) return;
    let actief = true;
    opslag
      .herhalingen(gebruikerId)
      .then((lijst) => {
        if (actief) planning.current = new Map(lijst.map((h) => [h.id, h]));
      })
      .catch(() => {
        // Zonder planning oefent de cursist gewoon verder; alleen het spreiden valt weg.
      });
    return () => {
      actief = false;
    };
  }, [gebruikerId]);

  const onthoud = useCallback(
    (kaartId: string, oordeel: Zelfoordeel) => {
      if (!gebruikerId) return;
      const nieuw = plan(id, kaartId, oordeel, planning.current.get(sleutel(id, kaartId)));
      planning.current.set(nieuw.id, nieuw);
      setVolgendeKeer(nieuw.volgende);
      opslag.bewaarHerhaling(gebruikerId, nieuw).catch(() => {});
    },
    [gebruikerId, id]
  );

  const meldQuizresultaat = useCallback(
    (foutVragen: string[], aantalVragen: number) => {
      opslag.stuurQuizresultaat(id, foutVragen, aantalVragen).catch(() => {});
      // Wie aangemeld is, krijgt de vragen later terug: wat fout ging snel, de rest later.
      if (!gebruikerId || !exercise || !herhalenAan) return;
      const nieuw = planNaQuiz(exercise, foutVragen, planning.current);
      if (nieuw.length === 0) return;
      for (const herhaling of nieuw) planning.current.set(herhaling.id, herhaling);
      setIngepland(nieuw.length);
      opslag.bewaarHerhalingen(gebruikerId, nieuw).catch(() => {});
    },
    [id, gebruikerId, exercise, herhalenAan]
  );

  /** Zet alles uit deze oefening in de planning: morgen de eerste beurt. */
  const planIn = useCallback(() => {
    if (!gebruikerId || !exercise) return;
    const nieuw = planVoorMorgen(exercise, planning.current);
    for (const herhaling of nieuw) planning.current.set(herhaling.id, herhaling);
    setIngepland(nieuw.length);
    if (nieuw.length > 0) opslag.bewaarHerhalingen(gebruikerId, nieuw).catch(() => {});
  }, [gebruikerId, exercise]);

  if (laden) {
    return <div className="h-64" aria-hidden />;
  }

  if (fout) return <GeenVerbinding />;

  if (!exercise) {
    return (
      <Melding titel="Deze oefening bestaat niet">
        Misschien werd ze verwijderd. Vraag je leraar om een nieuwe code.
      </Melding>
    );
  }

  // De maker, of een beheerder bij gedeeld materiaal: zij passen aan en zien wat er instuurde.
  const isEigenaar = isLeraar && magMateriaalBeheren(exercise, gebruiker, isBeheerder);

  if (exercise.verwijderdOp) {
    return isEigenaar ? (
      <Melding titel="Deze oefening zit in de prullenbak" terug={{ href: "/bibliotheek?toon=prullenbak", label: "Naar de prullenbak" }}>
        Cursisten kunnen ze nu niet openen. Zet ze terug in de prullenbak van je bibliotheek; de
        code blijft dezelfde.
      </Melding>
    ) : (
      <Melding titel="Deze oefening bestaat niet meer">
        Je leraar heeft ze weggehaald. Vraag om een nieuwe code.
      </Melding>
    );
  }

  // Bestaand materiaal van een werkvorm die uit staat, blijft bewaard maar opent niet.
  // Wat in test staat, opent voor iedereen met de link: een tester probeert het uit in zijn klas.
  if (!magMeedoen(exercise.type)) return <Uitgeschakeld />;
  // Een werkvorm voor cursisten die ook klassikaal kan: de leraar krijgt er een knop voor.
  const start = klassikaleStart(exercise);
  const speelKlassikaal =
    isLeraar && start && !isKlassikaal(exercise) && isAan(start.functie) ? start.href : null;
  const metKaarten = exercise.type === "flashcard" || exercise.type === "wordtrainer";
  // Een Woordrace plant een woord zelf in zodra het de hele ladder gehad heeft.
  const isRace = exercise.type === "race";
  // Een quiz plant haar vragen zelf in zodra ze af is; bij de andere werkvormen kiest de cursist.
  const metVragen = exercise.type === "quiz" || exercise.type === "lezen";
  const kanHerhalen =
    herhalenAan && !!gebruikerId && !metKaarten && !isRace && herhaalbareIds(exercise).length > 0;
  // Eén zin onder de speler: waarom je het zo doet.
  const tip = WERKVORMEN[exercise.type].tip;

  return (
    <div className="space-y-6 u-fade">

      {/* Kopbalk */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <button
          onClick={() => router.back()}
          className={`${vanuitMoodle ? "invisible" : ""} flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-merk-900 transition-colors shrink-0`}
          aria-hidden={vanuitMoodle || undefined}
          tabIndex={vanuitMoodle ? -1 : undefined}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Terug</span>
        </button>

        <div className="text-center min-w-0">
          <p className="text-xs font-semibold text-slate-500">
            {WERKVORMEN[exercise.type].label} · {inhoudSamenvatting(exercise)}
            {punten.keuze && ` · op ${punten.keuze.op} punten`}
          </p>
          <h1 className="font-extrabold text-lg sm:text-xl text-merk-900 leading-tight line-clamp-1">
            {exercise.title}
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {speelKlassikaal && exercise.type === "quiz" && (
            <Link
              href={speelKlassikaal}
              className="px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
              title="Speel deze quiz klassikaal: jij projecteert, cursisten antwoorden op hun gsm"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Speel klassikaal</span>
              <span className="sm:hidden">Klassikaal</span>
            </Link>
          )}
          {speelKlassikaal && exercise.type !== "quiz" && (
            <Link
              href={speelKlassikaal}
              className="p-2 rounded-xl text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors"
              title="Speel klassikaal: jij stuurt, de klas tekent"
              aria-label="Speel klassikaal: jij stuurt, de klas tekent"
            >
              <Presentation className="w-4 h-4" />
            </Link>
          )}
          <VolledigSchermKnop
            actief={volScherm.actief}
            onClick={volScherm.wissel}
            alleenIcoon
            className="p-2 rounded-xl text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors"
          />
          {isEigenaar && kanAanpassen(exercise.type) && (
            <Link
              href={`/bewerken/${exercise.id}`}
              className="p-2 rounded-xl text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors"
              title="Aanpassen"
              aria-label="Aanpassen"
            >
              <Pencil className="w-4 h-4" />
            </Link>
          )}
          {isAan("afdrukken") && (
            <Link
              href={`/afdrukken/${exercise.id}`}
              className="p-2 rounded-xl text-slate-500 hover:text-merk-900 hover:bg-slate-100 transition-colors"
              title="Afdrukken op papier"
            >
              <Printer className="w-4 h-4" />
            </Link>
          )}
          <button
            onClick={() => setIsShareOpen(true)}
            className="p-2 rounded-xl bg-merk-50 text-merk-900 hover:bg-merk/20 transition-colors"
            title="Deel met cursisten"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* De juiste speler voor deze werkvorm */}
      <div ref={volScherm.ref} className={volScherm.actief ? `${VOLSCHERM_KLASSE} flex flex-col` : "py-4"}>
        {volScherm.actief && (
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
            <p className="font-extrabold text-merk-900 line-clamp-1 min-w-0">{exercise.title}</p>
            <VolledigSchermKnop
              actief
              onClick={volScherm.sluit}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border bg-white border-slate-200 text-slate-700 hover:border-merk text-xs font-bold transition-colors"
            />
          </div>
        )}
        {/* my-auto: op een groot scherm staat de speler in het midden, niet bovenaan */}
        <div className={volScherm.actief ? "my-auto w-full py-6" : undefined}>
          <PuntenAanbieder value={punten}>
            <WerkvormSpeler
              oefening={exercise}
              isLeraar={isLeraar}
              onBeoordeeld={onthoud}
              onQuizKlaar={meldQuizresultaat}
            />
          </PuntenAanbieder>
        </div>
      </div>

      {/* Gespreid herhalen: alleen zinvol als er iets aan je account hangt */}
      {metKaarten && gebruikerId && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {volgendeKeer
              ? `We onthouden wat je wist. Deze kaart komt ${datumInWoorden(volgendeKeer)} terug op je startpagina. Een kaart die je drie keer in aparte beurten wist, komt pas na weken terug.`
              : "We onthouden wat je wist, zodat je kaarten op het juiste moment terugkomen op je startpagina: wat je niet wist morgen al, wat je wist pas na dagen."}
          </span>
        </p>
      )}

      {isRace && gebruikerId && herhalenAan && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2" role="status">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {volgendeKeer
              ? `Dat woord ken je nu. Het komt ${datumInWoorden(volgendeKeer)} terug bij Herhalen op je startpagina, en daarna telkens wat later.`
              : "Een woord dat je helemaal kent, komt later terug bij Herhalen op je startpagina: morgen een eerste keer, daarna telkens wat later."}
          </span>
        </p>
      )}

      {kanHerhalen && metVragen && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2" role="status">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {ingepland
              ? "We onthouden welke vragen je juist had. Wat fout ging, staat al klaar bij Herhalen op je startpagina; wat juist was, komt pas na dagen terug."
              : "Maak de vragen af, dan komen ze op het juiste moment terug op je startpagina: wat fout ging meteen, wat juist was pas na dagen."}
          </span>
        </p>
      )}

      {kanHerhalen && !metVragen && (
        <div className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          {ingepland === null ? (
            <span>
              Wil je dit niet vergeten?{" "}
              <button
                onClick={planIn}
                className="inline-flex items-center gap-1 font-bold text-merk-900 hover:underline"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Zet het in mijn herhaalplanning
              </button>
              . De vragen komen dan terug op je startpagina: morgen een eerste keer, daarna
              telkens wat later.
            </span>
          ) : (
            <span role="status">
              {ingepland > 0
                ? `${ingepland} ${ingepland === 1 ? "vraag komt" : "vragen komen"} morgen terug bij Herhalen op je startpagina.`
                : "Deze oefening staat al in je herhaalplanning."}
            </span>
          )}
        </div>
      )}

      {ingesloten && !gebruikerId && herhalenAan && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2">
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Wil je dit later herhalen?{" "}
            <a
              href={adresBuitenIframe()}
              target="_blank"
              rel="noopener"
              className="font-bold text-merk-900 hover:underline"
            >
              Open Open E-lab in een nieuw venster
            </a>{" "}
            en meld je aan met je schoolaccount. Dan komen de vragen op het juiste moment terug.
          </span>
        </p>
      )}

      {opPlank && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2" role="status">
          <BookMarked className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Deze oefening staat bij{" "}
            <Link href="/mijn-oefeningen" className="font-bold text-merk-900 hover:underline">
              Mijn oefeningen
            </Link>
            . Zo vind je ze de volgende keer terug zonder code.
          </span>
        </p>
      )}

      {!gebruikerId && !ingesloten && isAan("mijnoefeningen") && (
        <p className="max-w-lg mx-auto text-xs text-slate-500 flex items-start gap-2">
          <BookMarked className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Wil je deze oefening later terugvinden zonder code?{" "}
            <Link
              href="/aanmelden"
              onClick={() => onthoudTerugNaAanmelden(`/oefen/${id}`)}
              className="font-bold text-merk-900 hover:underline"
            >
              Meld je aan met je schoolaccount
            </Link>
            .
          </span>
        </p>
      )}

      {!isEigenaar && tip && <Studietip tekst={tip} className="max-w-lg mx-auto" />}

      {isEigenaar && <WerkvormLeraar oefening={exercise} />}

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title={exercise.title}
        shareCode={exercise.shareCode}
        id={exercise.id}
      />

    </div>
  );
}
