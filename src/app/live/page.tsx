"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Presentation, Zap, Gauge, Trophy, LayoutDashboard, Brush } from "lucide-react";
import { opslag, opslagGedeeld, useMateriaal } from "@/lib/opslag";
import { useAuth } from "@/lib/auth/AuthProvider";
import { BordInstellingen, Exercise, ExerciseType, LiveSessie, OefeningVan, WedstrijdInstellingen } from "@/lib/types";
import { WERKVORMEN, inhoudSamenvatting, isKlassikaal } from "@/lib/labels";
import { LeraarPoort } from "@/components/LeraarPoort";
import { Studietip } from "@/components/Studietip";
import { WedstrijdOpzet } from "@/werkvormen/quiz/wedstrijd/WedstrijdOpzet";
import { WedstrijdBord } from "@/werkvormen/quiz/wedstrijd/WedstrijdBord";
import { maakWedstrijdVragen, type WedstrijdVraag } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { BordOpzet } from "@/components/bord/BordOpzet";
import { BordLeraar } from "@/components/bord/BordLeraar";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { TekenenOpzet, type TekenenKeuzes } from "@/werkvormen/tekenen/klas/TekenenOpzet";
import { TekenenBord } from "@/werkvormen/tekenen/klas/TekenenBord";
import { BEGRIPSMETER_OPTIES, LETTERS, nieuweSessie, vraagVan } from "@/components/live/sessie";
import { MateriaalOpzet, MateriaalSectie, SnelStartKnop } from "@/components/live/Keuzes";
import { SnelleVraagOpzet } from "@/components/live/SnelleVraagOpzet";
import { Projectiescherm } from "@/components/live/Projectiescherm";
import { EerdereSessies } from "@/components/live/EerdereSessies";

/*
 * De livepagina kiest wat er start en houdt bij welke sessie loopt. Elk sessietype heeft
 * zijn eigen opzet en zijn eigen projectiescherm, in src/components (live, wedstrijd, bord,
 * tekenen).
 */

function LiveInhoud() {
  const searchParams = useSearchParams();
  const oefeningId = searchParams.get("oefening");
  const wedstrijdId = searchParams.get("wedstrijd");
  const tekenenId = searchParams.get("tekenen");
  const { gebruiker, isLeraar } = useAuth();
  const { isAan } = useInstellingen();
  const { oefeningen: exercises, laden } = useMateriaal();

  const [gekozen, setGekozen] = useState<Exercise | null>(null);
  const [opzet, setOpzet] = useState<"snellevraag" | "bord" | null>(null);
  const [sessie, setSessie] = useState<LiveSessie | null>(null);
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);
  // Quizwedstrijd: eerst een quiz kiezen en instellen, dan loopt ze met gehusselde vragen.
  const [wedstrijdKeuze, setWedstrijdKeuze] = useState<OefeningVan<"quiz"> | null>(null);
  const [wedstrijd, setWedstrijd] = useState<{ oefening: OefeningVan<"quiz">; vragen: WedstrijdVraag[] } | null>(null);
  // Teken uit je geheugen: eerst een reeks kiezen en instellen.
  const [tekenKeuze, setTekenKeuze] = useState<OefeningVan<"tekenen"> | null>(null);
  const [tekenReeks, setTekenReeks] = useState<OefeningVan<"tekenen"> | null>(null);

  /**
   * Het overzicht bevat de inhoud niet: wie iets kiest of met een link binnenkomt, krijgt
   * de volledige oefening pas dan.
   */
  const haalOp = async (id: string): Promise<Exercise | null> => {
    try {
      const ex = await opslag.oefening(id);
      if (!ex) setFout("Dit materiaal bestaat niet meer.");
      return ex;
    } catch {
      setFout("Het materiaal ophalen is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
      return null;
    }
  };

  const kiesMateriaal = async (id: string) => setGekozen(await haalOp(id));
  const kiesWedstrijd = async (id: string) => {
    const ex = await haalOp(id);
    if (ex?.type === "quiz") setWedstrijdKeuze(ex);
  };
  const kiesTekenen = async (id: string) => {
    const ex = await haalOp(id);
    if (ex?.type === "tekenen") setTekenKeuze(ex);
  };

  // /live?oefening=<id>, ?wedstrijd=<id> of ?tekenen=<id> opent meteen dat materiaal.
  useEffect(() => {
    if (!isLeraar) return;
    if (oefeningId) kiesMateriaal(oefeningId);
    if (wedstrijdId && isAan("wedstrijd")) kiesWedstrijd(wedstrijdId);
    if (tekenenId && isAan("tekenen")) kiesTekenen(tekenenId);
    // De URL is wat telt; isAan volgt uit de instellingen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oefeningId, wedstrijdId, tekenenId, isLeraar]);

  const klassikaal = exercises.filter(isKlassikaal);
  const metInhoud = (type: ExerciseType) => exercises.filter((ex) => ex.type === type && ex.aantal > 0);
  const tekenreeksen = metInhoud("tekenen");
  const quizzen = metInhoud("quiz");

  const start = async (nieuw: LiveSessie) => {
    if (bezig) return;
    setBezig(true);
    setFout("");
    try {
      await opslag.startSessie(nieuw);
      setSessie(nieuw);
    } catch {
      setFout("De sessie starten is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  };

  const startMateriaal = (ex: Exercise) => {
    if (!gebruiker) return;
    start(
      nieuweSessie(gebruiker, ex.type === "wordcloud" ? "wordcloud" : "poll", {
        oefeningId: ex.id,
        titel: ex.title,
        vraag: vraagVan(ex),
        opties: ex.type === "poll" ? ex.content.pollOptions : [],
      })
    );
  };

  const startSnelleVraag = (vraag: string, aantal: number) => {
    if (!gebruiker) return;
    start(
      nieuweSessie(gebruiker, "snellevraag", {
        titel: "Snelle vraag",
        vraag: vraag.trim() || "Kijk naar het bord",
        opties: LETTERS.slice(0, aantal),
      })
    );
  };

  const startWedstrijd = async (instellingen: WedstrijdInstellingen) => {
    if (!gebruiker || !wedstrijdKeuze) return;
    const vragen = maakWedstrijdVragen(wedstrijdKeuze.content.questions);
    setWedstrijd({ oefening: wedstrijdKeuze, vragen });
    await start(
      nieuweSessie(gebruiker, "quiz", {
        oefeningId: wedstrijdKeuze.id,
        titel: wedstrijdKeuze.title,
        vraag: wedstrijdKeuze.title,
        quiz: { fase: "wachtruimte", vraagNr: -1, aantalVragen: vragen.length, instellingen },
      })
    );
  };

  const startBord = (opdracht: string, instellingen: BordInstellingen) => {
    if (!gebruiker) return;
    start(
      nieuweSessie(gebruiker, "bord", {
        titel: "Whiteboard",
        vraag: opdracht,
        bord: instellingen,
      })
    );
  };

  const startTekenen = async (keuzes: TekenenKeuzes) => {
    const opdrachten = tekenKeuze?.content.tekenopdrachten ?? [];
    if (!gebruiker || !tekenKeuze || opdrachten.length === 0) return;
    setTekenReeks(tekenKeuze);
    // Alleen de naam gaat naar de toestellen; het beeld blijft op het bord van de leraar.
    await start(
      nieuweSessie(gebruiker, "tekenen", {
        oefeningId: tekenKeuze.id,
        titel: tekenKeuze.title,
        vraag: tekenKeuze.title,
        tekenen: {
          nr: 0,
          aantal: opdrachten.length,
          naam: opdrachten[0].naam,
          seconden: keuzes.seconden,
          namen: keuzes.namen,
          gestartOp: new Date().toISOString(),
        },
      })
    );
  };

  /** Een sessie van eerder opnieuw op het bord, om het resultaat te tonen of te bewaren. */
  const heropen = async (eerder: LiveSessie) => {
    setFout("");
    if (eerder.type === "tekenen") {
      // De tekeningen horen bij de reeks: zonder de reeks valt er niets te vergelijken.
      const ex = eerder.oefeningId ? await haalOp(eerder.oefeningId) : null;
      if (ex?.type !== "tekenen") {
        // Bestaat de reeks niet meer, dan zei haalOp dat al; hier de gevallen waar die zweeg.
        if (!eerder.oefeningId || ex) setFout("De reeks van deze sessie bestaat niet meer.");
        return;
      }
      setTekenReeks(ex);
    }
    setSessie(eerder);
  };

  const startBegripsmeter = () => {
    if (!gebruiker) return;
    start(
      nieuweSessie(gebruiker, "begripsmeter", {
        titel: "Begripsmeter",
        vraag: "Hoe goed volg je op dit moment?",
        opties: BEGRIPSMETER_OPTIES,
      })
    );
  };

  if (laden) return <div className="h-64" aria-hidden />;

  if (!isLeraar) {
    return (
      <LeraarPoort uitleg="Projecteren doet de leraar. Als cursist doe je mee via de pincode op het digibord." />
    );
  }

  if (sessie?.type === "quiz" && wedstrijd) {
    return (
      <WedstrijdBord
        sessie={sessie}
        oefening={wedstrijd.oefening}
        vragen={wedstrijd.vragen}
        onStop={() => {
          setSessie(null);
          setWedstrijd(null);
          setWedstrijdKeuze(null);
        }}
      />
    );
  }

  if (sessie?.type === "tekenen" && tekenReeks) {
    return (
      <TekenenBord
        sessie={sessie}
        oefening={tekenReeks}
        onStop={() => {
          setSessie(null);
          setTekenReeks(null);
          setTekenKeuze(null);
        }}
      />
    );
  }

  if (sessie?.type === "bord") {
    return (
      <BordLeraar
        sessie={sessie}
        onStop={() => {
          setSessie(null);
          setOpzet(null);
        }}
      />
    );
  }

  if (sessie) {
    return (
      <Projectiescherm
        sessie={sessie}
        onStop={() => {
          // Terug naar het keuzescherm, niet naar het opzetformulier van daarnet.
          setSessie(null);
          setOpzet(null);
          setGekozen(null);
        }}
      />
    );
  }

  /* ── Keuzescherm ──────────────────────────────────────────────────────── */
  return (
    <div className="max-w-3xl mx-auto space-y-8 u-fade">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-merk-900 tracking-tight mb-1">
          Start in de klas
        </h1>
        <p className="text-sm text-slate-600">
          Jij projecteert op het digibord. Cursisten antwoorden anoniem met hun smartphone. Ze
          hoeven niet in te loggen.
        </p>
      </div>

      <Studietip plek="live" />

      {!opslagGedeeld && (
        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <strong>Demo:</strong> zonder Firebase-project werkt een sessie alleen tussen tabbladen
          van deze browser. Open de deelnamepagina in een tweede tabblad om het te proberen.
        </p>
      )}

      {fout && (
        <p role="alert" className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {fout}
        </p>
      )}

      {tekenKeuze ? (
        <TekenenOpzet
          oefening={tekenKeuze}
          bezig={bezig}
          onStart={startTekenen}
          onAnnuleer={() => setTekenKeuze(null)}
        />
      ) : wedstrijdKeuze ? (
        <WedstrijdOpzet
          oefening={wedstrijdKeuze}
          bezig={bezig}
          onStart={startWedstrijd}
          onAnnuleer={() => setWedstrijdKeuze(null)}
        />
      ) : gekozen ? (
        <MateriaalOpzet
          oefening={gekozen}
          bezig={bezig}
          onStart={() => startMateriaal(gekozen)}
          onAnnuleer={() => setGekozen(null)}
        />
      ) : (
        <>
          {/* Zonder voorbereiding: het meest gebruikte deel, dus bovenaan */}
          {(isAan("snellevraag") || isAan("begripsmeter") || isAan("bord")) && (
          <section>
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600 mb-1">
              Nu meteen, zonder voorbereiding
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Je hoeft niets klaar te zetten. Start, laat de pincode staan en ga door met je les.
            </p>

            {opzet === "snellevraag" ? (
              <SnelleVraagOpzet
                bezig={bezig}
                onStart={startSnelleVraag}
                onAnnuleer={() => setOpzet(null)}
              />
            ) : opzet === "bord" ? (
              <BordOpzet bezig={bezig} onStart={startBord} onAnnuleer={() => setOpzet(null)} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isAan("snellevraag") && (
                  <SnelStartKnop
                    icon={Zap}
                    titel="Snelle vraag"
                    uitleg="Jij stelt de vraag hardop, cursisten kiezen A tot D. Je ziet de verdeling, niet wie wat koos."
                    onClick={() => setOpzet("snellevraag")}
                  />
                )}
                {isAan("begripsmeter") && (
                  <SnelStartKnop
                    icon={Gauge}
                    titel="Begripsmeter"
                    uitleg="Iedereen zet zichzelf op groen, oranje of rood. Ze mogen dat de hele les bijstellen."
                    onClick={startBegripsmeter}
                    bezig={bezig}
                  />
                )}
                {isAan("bord") && (
                  <SnelStartKnop
                    icon={LayoutDashboard}
                    titel="Whiteboard"
                    uitleg="Jij en je cursisten zetten tekst, foto's, tekeningen, filmpjes of ingesproken audio op één bord. Jij kiest wat mag."
                    onClick={() => setOpzet("bord")}
                  />
                )}
              </div>
            )}
          </section>
          )}

          {/* Quizwedstrijd: een Eenvoudige quiz, maar klassikaal en met punten */}
          {isAan("wedstrijd") && (
            <MateriaalSectie
              titel="Quizwedstrijd"
              uitleg="Speel een quiz klassikaal, met bijnamen, punten en een podium. Standaard zonder tijdsdruk, en na elke vraag eerst de uitleg. Handig om een les te openen of af te sluiten."
              oefeningen={quizzen}
              icon={Trophy}
              regel={inhoudSamenvatting}
              leeg={{
                tekst: "Je hebt nog geen quiz om mee te spelen.",
                knop: "Maak een quiz",
                href: "/maken?vorm=quiz",
              }}
              onKies={(ex) => kiesWedstrijd(ex.id)}
            />
          )}

          {/* Teken uit je geheugen: een reeks afbeeldingen, de leraar bepaalt het tempo */}
          {isAan("tekenen") && (
            <MateriaalSectie
              titel="Teken uit je geheugen"
              uitleg="De klas krijgt alleen een naam, bijvoorbeeld een logo of een vlag, en tekent het uit het geheugen. Daarna toon jij het origineel en vergelijken jullie samen."
              oefeningen={tekenreeksen}
              icon={Brush}
              regel={inhoudSamenvatting}
              leeg={{
                tekst: "Je hebt nog geen reeks om te tekenen.",
                knop: "Maak een tekenreeks",
                href: "/maken?vorm=tekenen",
              }}
              onKies={(ex) => kiesTekenen(ex.id)}
            />
          )}

          <MateriaalSectie
            titel="Uit je materiaal"
            oefeningen={klassikaal}
            einde={Presentation}
            regel={(ex) => WERKVORMEN[ex.type].label}
            leeg={{
              tekst: "Je hebt nog geen live poll of woordwolk klaarstaan.",
              knop: "Nieuwe oefening maken",
              href: "/maken",
            }}
            onKies={(ex) => kiesMateriaal(ex.id)}
          />

          {gebruiker && <EerdereSessies hostId={gebruiker.id} onOpen={heropen} />}
        </>
      )}
    </div>
  );
}

export default function LivePagina() {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <LiveInhoud />
    </Suspense>
  );
}
