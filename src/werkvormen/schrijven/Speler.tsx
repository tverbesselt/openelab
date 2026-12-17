"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bot, CheckCircle2, Eye, Loader2, PenLine, Send } from "lucide-react";
import { opslag, apparaatId } from "@/lib/opslag";
import {
  MAX_LOG,
  MAX_NAAM,
  MAX_TEKST,
  leesLog,
  telWoorden,
  verschil,
  voegToe,
  type Soort,
  type Stap,
} from "@/lib/schrijven";
import {
  BEURTEN_MEE,
  MAX_VRAAG,
  MAX_VRAGEN,
  aantalVragen,
  bewaarGesprek,
  komtVanAssistent,
  leesGesprek,
  niveauVan,
  type Beurt,
  type Niveau,
} from "@/lib/schrijfhulp";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import type { Schrijfopdracht } from "@/lib/types";
import type { SpelerProps } from "../soorten";

/*
 * Het schrijfvlak van een schrijfopdracht.
 *
 * De cursist leest eerst wat er bijgehouden wordt en kiest een naam. Daarna schrijft hij in
 * een gewoon tekstvak. Elke wijziging komt in een logboek (src/lib/schrijven.ts): wat erbij
 * kwam of verdween, wanneer, en of het getypt of geplakt is. Tekst en logboek blijven op het
 * toestel staan en gaan om de halve minuut naar de leraar. Teruglezen van de server kan de
 * cursist niet: wie verder wil schrijven, doet dat op hetzelfde toestel.
 *
 * Liet de leraar een schrijfassistent toe, dan staat die onder het schrijfvlak. Het gesprek
 * gaat mee naar de leraar, en wat de cursist uit een antwoord in zijn tekst zet, krijgt in
 * het logboek een eigen herkomst.
 *
 * Een leraar die de oefening bekijkt, ziet hetzelfde scherm als proef: daar wordt niets
 * van bewaard.
 */

export default function Speler({ oefening, isLeraar }: SpelerProps<"schrijven">) {
  return <Schrijfvlak oefeningId={oefening.id} opdracht={oefening.content.schrijfopdracht} proef={isLeraar} />;
}

/** Hoe vaak het werk naar de leraar gaat terwijl er geschreven wordt. */
const BEWAAR_MS = 25_000;
/** Hoe snel na een wijziging de kopie op het toestel bijgewerkt is. */
const KLAD_MS = 1_500;

const kladSleutel = (oefeningId: string) => `openelab_schrijven_${oefeningId}`;

interface Klad {
  naam: string;
  tekst: string;
  log: Stap[];
  gesprek: Beurt[];
  begonnenOp: string;
  ingediend: boolean;
  afgekapt: boolean;
}

function leesKlad(oefeningId: string): Klad | null {
  try {
    const ruw = localStorage.getItem(kladSleutel(oefeningId));
    if (!ruw) return null;
    const klad = JSON.parse(ruw) as Partial<Klad>;
    if (typeof klad.naam !== "string" || typeof klad.tekst !== "string" || typeof klad.begonnenOp !== "string") {
      return null;
    }
    return {
      naam: klad.naam,
      tekst: klad.tekst,
      log: leesLog(JSON.stringify(klad.log ?? [])),
      gesprek: leesGesprek(JSON.stringify(klad.gesprek ?? [])),
      begonnenOp: klad.begonnenOp,
      ingediend: klad.ingediend === true,
      afgekapt: klad.afgekapt === true,
    };
  } catch {
    return null;
  }
}

/** Wat het toestel bijhoudt naast wat op het scherm staat. Verandert zonder opnieuw te tekenen. */
interface Werk {
  naam: string;
  tekst: string;
  log: Stap[];
  gesprek: Beurt[];
  begonnenOp: string;
  ingediend: boolean;
  afgekapt: boolean;
  /** Geschatte grootte van het logboek, om te weten wanneer het vol zit. */
  logGrootte: number;
  /** Er is iets veranderd dat de leraar nog niet heeft. */
  teBewaren: boolean;
}

type Fase = "laden" | "welkom" | "schrijven" | "ingediend";
type Stand = { soort: "stil" } | { soort: "bewaard"; om: string } | { soort: "fout" };

function Schrijfvlak({ oefeningId, opdracht, proef }: { oefeningId: string; opdracht: Schrijfopdracht; proef: boolean }) {
  const [fase, setFase] = useState<Fase>("laden");
  const [naam, setNaam] = useState("");
  const [tekst, setTekst] = useState("");
  const [stand, setStand] = useState<Stand>({ soort: "stil" });
  const [bezig, setBezig] = useState(false);
  const [gesprek, setGesprek] = useState<Beurt[]>([]);
  const { magMeedoen } = useInstellingen();
  // Geen assistent als de leraar er geen koos, of als de beheerder hem uitzette.
  const niveau = niveauVan(magMeedoen("schrijfhulp") ? opdracht : null);
  const metAssistent = niveau.id !== "geen";

  const werk = useRef<Werk | null>(null);
  /** Wat de volgende wijziging is, als er net geplakt of gesleept werd. */
  const volgende = useRef<Soort | null>(null);
  /** Wat de cursist het laatst uit zijn eigen tekst kopieerde of knipte. */
  const eigenKnipsel = useRef("");
  const kladTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const klad = proef ? null : leesKlad(oefeningId);
    if (klad) {
      werk.current = { ...klad, logGrootte: JSON.stringify(klad.log).length, teBewaren: false };
      setNaam(klad.naam);
      setTekst(klad.tekst);
      setGesprek(klad.gesprek);
      setFase(klad.ingediend ? "ingediend" : "schrijven");
    } else {
      setFase("welkom");
    }
  }, [oefeningId, proef]);

  const bewaarKlad = useCallback(() => {
    const w = werk.current;
    if (!w || proef) return;
    try {
      const klad: Klad = {
        naam: w.naam,
        tekst: w.tekst,
        log: w.log,
        gesprek: w.gesprek,
        begonnenOp: w.begonnenOp,
        ingediend: w.ingediend,
        afgekapt: w.afgekapt,
      };
      localStorage.setItem(kladSleutel(oefeningId), JSON.stringify(klad));
    } catch {
      // Geen plaats meer op het toestel: de leraar krijgt het werk wel nog.
    }
  }, [oefeningId, proef]);

  const stuur = useCallback(async (): Promise<boolean> => {
    const w = werk.current;
    if (!w || proef) return true;
    w.teBewaren = false;
    const nu = new Date();
    try {
      await opslag.bewaarSchrijfwerk(oefeningId, {
        id: apparaatId(),
        naam: w.naam,
        tekst: w.tekst,
        log: JSON.stringify(w.log),
        begonnenOp: w.begonnenOp,
        bewaardOp: nu.toISOString(),
        ingediend: w.ingediend,
        afgekapt: w.afgekapt,
        ...(w.gesprek.length > 0 ? { gesprek: bewaarGesprek(w.gesprek) } : {}),
      });
      setStand({ soort: "bewaard", om: nu.toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" }) });
      return true;
    } catch {
      w.teBewaren = true;
      setStand({ soort: "fout" });
      return false;
    }
  }, [oefeningId, proef]);

  // Tussendoor bewaren, en nog eens als het tabblad naar de achtergrond gaat.
  useEffect(() => {
    if (fase !== "schrijven") return;
    const timer = setInterval(() => {
      if (werk.current?.teBewaren) void stuur();
    }, BEWAAR_MS);
    const bijVerbergen = () => {
      if (document.visibilityState !== "hidden") return;
      bewaarKlad();
      if (werk.current?.teBewaren) void stuur();
    };
    document.addEventListener("visibilitychange", bijVerbergen);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", bijVerbergen);
    };
  }, [fase, stuur, bewaarKlad]);

  useEffect(
    () => () => {
      if (kladTimer.current) clearTimeout(kladTimer.current);
    },
    []
  );

  const begin = (e: React.FormEvent) => {
    e.preventDefault();
    const gekozen = naam.trim().slice(0, MAX_NAAM);
    if (!gekozen) return;
    werk.current = {
      naam: gekozen,
      tekst: "",
      log: [],
      gesprek: [],
      begonnenOp: new Date().toISOString(),
      ingediend: false,
      afgekapt: false,
      logGrootte: 0,
      teBewaren: false,
    };
    setNaam(gekozen);
    bewaarKlad();
    setFase("schrijven");
  };

  const wijzig = (ruw: string) => {
    const w = werk.current;
    if (!w) return;
    const nieuw = ruw.length > MAX_TEKST ? ruw.slice(0, MAX_TEKST) : ruw;
    const v = verschil(w.tekst, nieuw);
    if (!v) return;
    const soort = volgende.current ?? "t";
    volgende.current = null;

    if (!w.afgekapt) {
      voegToe(w.log, Date.now() - new Date(w.begonnenOp).getTime(), v.positie, v.gewist, v.tekst, soort);
      // Ruim geteld: de tekst zelf, en wat een stap er in JSON omheen zet.
      w.logGrootte += v.tekst.length * 2 + 40;
      if (w.logGrootte > MAX_LOG) w.afgekapt = true;
    }
    w.tekst = nieuw;
    w.teBewaren = true;
    setTekst(nieuw);

    if (kladTimer.current) clearTimeout(kladTimer.current);
    kladTimer.current = setTimeout(bewaarKlad, KLAD_MS);
  };

  /** Er komt tekst van buiten het typen: onthoud voor de volgende wijziging wat het is. */
  const meldInvoegen = (ingevoegd: string) => {
    const zelfde = (a: string, b: string) => a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
    volgende.current =
      ingevoegd && zelfde(ingevoegd, eigenKnipsel.current)
        ? "v"
        : komtVanAssistent(ingevoegd, werk.current?.gesprek ?? [])
          ? "a"
          : "p";
    // Leverde het niets op (bijvoorbeeld een leeg klembord), dan geldt het niet voor wat volgt.
    setTimeout(() => {
      volgende.current = null;
    }, 50);
  };

  const onthoudSelectie = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const vak = e.currentTarget;
    eigenKnipsel.current = vak.value.slice(vak.selectionStart, vak.selectionEnd);
  };

  const dienIn = async () => {
    const w = werk.current;
    if (!w) return;
    setBezig(true);
    w.ingediend = true;
    const gelukt = await stuur();
    setBezig(false);
    if (!gelukt) {
      w.ingediend = false;
      return;
    }
    bewaarKlad();
    setFase("ingediend");
  };

  const schrijfVerder = () => {
    const w = werk.current;
    if (!w) return;
    w.ingediend = false;
    w.teBewaren = true;
    bewaarKlad();
    setFase("schrijven");
  };

  /** Een vraag en het antwoord erop komen bij het werk, en gaan mee naar de leraar. */
  const voegBeurtenToe = (vraag: string, antwoord: string, gevraagdOp: number) => {
    const w = werk.current;
    if (!w) return;
    const begin = new Date(w.begonnenOp).getTime();
    w.gesprek = [...w.gesprek, [gevraagdOp - begin, "c", vraag], [Date.now() - begin, "a", antwoord]];
    w.teBewaren = true;
    setGesprek(w.gesprek);
    bewaarKlad();
  };

  if (fase === "laden") return null;

  const woorden = telWoorden(tekst);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {proef && (
        <p className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <Eye className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
          <span>
            Je bekijkt dit als leraar. Zo ziet een cursist de opdracht; wat jij hier typt, wordt niet bewaard.
          </span>
        </p>
      )}

      <section className="bg-white rounded-2xl p-6 border border-slate-200">
        <h2 className="text-sm font-extrabold text-merk-900 mb-2">De opdracht</h2>
        <p className="text-base text-slate-900 whitespace-pre-wrap">{opdracht.opdracht}</p>
        {opdracht.richtlijnen && (
          <p className="text-sm text-slate-600 whitespace-pre-wrap mt-3 pt-3 border-t border-slate-100">
            {opdracht.richtlijnen}
          </p>
        )}
      </section>

      {fase === "welkom" && (
        <form onSubmit={begin} className="bg-white rounded-2xl p-6 border border-slate-200 space-y-4 u-pop">
          <div>
            <h2 className="text-lg font-extrabold text-merk-900 mb-2">Voor je begint</h2>
            <p className="text-sm text-slate-700 mb-2">
              Je schrijft je tekst hier, in je browser. Je leraar ziet daarna niet alleen je tekst, maar ook hoe je
              hem geschreven hebt:
            </p>
            <ul className="text-sm text-slate-700 list-disc pl-5 space-y-1">
              <li>wat je typte, en wat je weer wiste;</li>
              <li>wat je plakte uit een andere plek;</li>
              {metAssistent && <li>wat je aan de assistent vroeg, en wat je van hem overnam;</li>}
              <li>hoe lang je schreef en waar je pauzeerde.</li>
            </ul>
            {metAssistent && (
              <p className="text-sm text-slate-700 mt-2">
                Bij deze opdracht is er een <strong>AI-assistent</strong>. {niveau.voorCursist} Je tekst en je
                vragen gaan daarvoor naar OpenAI, zonder je naam. Zet er geen persoonlijke gegevens in die er niet
                moeten staan.
              </p>
            )}
            <p className="text-sm text-slate-700 mt-2">
              Dat is er niet om je te betrappen. Zo kunnen jullie samen bekijken hoe je schrijft en wat je kan
              helpen. Alleen je leraar ziet het. Een half jaar nadat je er het laatst aan schreef, wordt het
              vanzelf gewist.
            </p>
          </div>

          <label className="block">
            <span className="block text-sm font-bold text-slate-800 mb-1.5">Je naam</span>
            <input
              type="text"
              value={naam}
              onChange={(e) => setNaam(e.target.value)}
              maxLength={MAX_NAAM}
              required
              autoComplete="off"
              placeholder="Zo herkent je leraar je tekst"
              className="w-full p-3 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none"
            />
          </label>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2"
          >
            <PenLine className="w-4 h-4" />
            Ik heb dit gelezen en begin
          </button>
        </form>
      )}

      {fase === "schrijven" && (
        <section className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
          <label htmlFor="schrijfvlak" className="block text-sm font-bold text-slate-800 mb-2">
            Je tekst
          </label>
          <textarea
            id="schrijfvlak"
            value={tekst}
            onChange={(e) => wijzig(e.target.value)}
            onPaste={(e) => meldInvoegen(e.clipboardData.getData("text"))}
            onDrop={(e) => meldInvoegen(e.dataTransfer.getData("text"))}
            onCopy={onthoudSelectie}
            onCut={onthoudSelectie}
            onDragStart={onthoudSelectie}
            rows={16}
            spellCheck
            placeholder="Begin hier te schrijven ..."
            className="w-full min-h-[45vh] p-4 text-base leading-relaxed rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:bg-white focus:border-merk focus:outline-none resize-y"
          />

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-sm text-slate-700" aria-live="off">
              <span className="font-bold">{woorden}</span> {woorden === 1 ? "woord" : "woorden"}
              {opdracht.minWoorden > 0 && <span className="text-slate-500"> · richtgetal {opdracht.minWoorden}</span>}
            </p>
            <p className="text-xs text-slate-500 flex-1" role="status">
              {stand.soort === "bewaard" && `Bewaard om ${stand.om}`}
              {stand.soort === "fout" && (
                <span className="font-semibold text-rose-800">
                  Bewaren lukt nu niet. Je tekst blijft op dit toestel staan; we proberen het opnieuw.
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={dienIn}
              disabled={bezig || tekst.trim().length === 0}
              className="px-5 py-2.5 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-60 text-white font-bold text-sm transition-colors"
            >
              {bezig ? "Bezig met indienen ..." : "Dien in"}
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Je tekst bewaart zichzelf terwijl je schrijft. Verder werken kan later, op dit toestel en in deze browser.
          </p>
        </section>
      )}

      {fase === "schrijven" && metAssistent && (
        <Assistent
          oefeningId={oefeningId}
          niveau={niveau}
          gesprek={gesprek}
          tekst={() => werk.current?.tekst ?? ""}
          onBeurt={voegBeurtenToe}
        />
      )}

      {fase === "ingediend" && (
        <section className="bg-white rounded-2xl p-6 border border-slate-200 u-pop">
          <div className="text-center mb-4">
            <CheckCircle2 className="w-10 h-10 text-merk mx-auto mb-2" />
            <p className="font-bold text-base text-merk-900">
              {proef ? "Zo ziet de cursist dat het ingediend is" : "Je tekst is ingediend"}
            </p>
            <p className="text-sm text-slate-600">
              {woorden} {woorden === 1 ? "woord" : "woorden"}. Je leraar kan je tekst nu bekijken.
            </p>
          </div>
          <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-4">
            {tekst}
          </p>
          <button
            type="button"
            onClick={schrijfVerder}
            className="mt-4 text-sm font-bold text-merk-900 hover:underline"
          >
            Toch nog verder schrijven
          </button>
        </section>
      )}
    </div>
  );
}

/**
 * De schrijfassistent: de cursist stelt een vraag, de server antwoordt binnen wat de leraar
 * toeliet. De tekst van dit moment gaat mee, zodat de assistent weet waarover het gaat.
 */
function Assistent({
  oefeningId,
  niveau,
  gesprek,
  tekst,
  onBeurt,
}: {
  oefeningId: string;
  niveau: Niveau;
  gesprek: Beurt[];
  /** De tekst op het moment van de vraag. */
  tekst: () => string;
  onBeurt: (vraag: string, antwoord: string, gevraagdOp: number) => void;
}) {
  const [vraag, setVraag] = useState("");
  const [wacht, setWacht] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const einde = useRef<HTMLDivElement | null>(null);
  const over = MAX_VRAGEN - aantalVragen(gesprek);

  useEffect(() => {
    if (gesprek.length > 0 || wacht) einde.current?.scrollIntoView({ block: "nearest" });
  }, [gesprek.length, wacht]);

  const stel = async (e: React.FormEvent) => {
    e.preventDefault();
    const gesteld = vraag.trim();
    if (!gesteld || wacht) return;
    const gevraagdOp = Date.now();
    setWacht(gesteld);
    setVraag("");
    setFout("");
    try {
      const antwoord = await fetch("/api/schrijfhulp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oefeningId,
          toestel: apparaatId(),
          vraag: gesteld,
          tekst: tekst(),
          eerder: gesprek.slice(-BEURTEN_MEE).map(([, wie, wat]) => ({ wie, tekst: wat })),
        }),
      });
      const data = (await antwoord.json().catch(() => ({}))) as { antwoord?: string; fout?: string };
      if (!antwoord.ok || !data.antwoord) {
        setFout(data.fout ?? "De assistent antwoordt nu niet. Schrijf gerust verder en probeer het straks opnieuw.");
        setVraag(gesteld);
        return;
      }
      onBeurt(gesteld, data.antwoord, gevraagdOp);
    } catch {
      setFout("Geen verbinding met de assistent. Schrijf gerust verder en probeer het straks opnieuw.");
      setVraag(gesteld);
    } finally {
      setWacht(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200" aria-label="Schrijfassistent">
      <h2 className="text-sm font-extrabold text-merk-900 flex items-center gap-2">
        <Bot className="w-4 h-4" />
        Assistent
      </h2>
      <p className="text-xs text-slate-600 mt-1">
        {niveau.voorCursist} Je leraar leest dit gesprek. Een AI kan zich vergissen: jij beslist wat in je tekst
        komt.
      </p>

      {(gesprek.length > 0 || wacht) && (
        <div className="mt-3 max-h-96 overflow-y-auto space-y-2 pr-1" role="log" aria-live="polite">
          {gesprek.map(([, wie, wat], i) => (
            <Ballon key={i} wie={wie} tekst={wat} />
          ))}
          {wacht && (
            <>
              <Ballon wie="c" tekst={wacht} />
              <p className="text-xs text-slate-500 inline-flex items-center gap-2 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                De assistent denkt na ...
              </p>
            </>
          )}
          <div ref={einde} />
        </div>
      )}

      {fout && (
        <p role="alert" className="mt-3 text-xs font-semibold text-rose-800">
          {fout}
        </p>
      )}

      {over > 0 ? (
        <form onSubmit={stel} className="mt-3 flex items-end gap-2">
          <label className="flex-1">
            <span className="sr-only">Je vraag aan de assistent</span>
            <textarea
              value={vraag}
              onChange={(e) => setVraag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              maxLength={MAX_VRAAG}
              placeholder="Stel je vraag ..."
              className="w-full p-3 text-sm rounded-xl bg-white border border-veldrand text-slate-900 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none resize-y"
            />
          </label>
          <button
            type="submit"
            disabled={!vraag.trim() || wacht !== null}
            className="shrink-0 px-4 py-3 rounded-xl bg-merk-800 hover:bg-merk-900 disabled:opacity-60 text-white font-bold text-sm transition-colors inline-flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            Vraag
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
          Je stelde {MAX_VRAGEN} vragen: meer kan bij deze opdracht niet. Schrijf nu zelf verder.
        </p>
      )}
      {over > 0 && over <= 5 && (
        <p className="mt-1.5 text-xs text-slate-500">
          Nog {over} {over === 1 ? "vraag" : "vragen"} over.
        </p>
      )}
    </section>
  );
}

function Ballon({ wie, tekst }: { wie: "c" | "a"; tekst: string }) {
  return (
    <div className={wie === "c" ? "flex justify-end" : "flex justify-start"}>
      <p
        className={`max-w-[85%] text-sm whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 ${
          wie === "c" ? "bg-merk-800 text-white" : "bg-slate-100 text-slate-900"
        }`}
      >
        <span className="sr-only">{wie === "c" ? "Jij: " : "Assistent: "}</span>
        {tekst}
      </p>
    </div>
  );
}
