"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronDown, ChevronRight, Download, Inbox, Pause, Play, Trash2 } from "lucide-react";
import { opslag } from "@/lib/opslag";
import { bestandsnaam, datumTijd, downloadCsv } from "@/lib/csv";
import {
  PAUZE_MS,
  aandeel,
  alsDuur,
  alsKlok,
  kengetallen,
  leesLog,
  speelAf,
  type Kengetallen,
  type Schrijfwerk,
  type Soort,
  type Stap,
} from "@/lib/schrijven";
import { aantalVragen, leesGesprek, type Beurt } from "@/lib/schrijfhulp";
import type { LeraarProps } from "../soorten";

/*
 * Wat cursisten schreven, voor wie de schrijfopdracht beheert: per cursist de kengetallen,
 * en een tijdlijn die toont hoe de tekst gegroeid is. Was er een schrijfassistent, dan staat
 * het gesprek erbij en heeft wat de cursist ervan overnam een eigen kleur.
 */

export default function Werken({ oefening }: LeraarProps<"schrijven">) {
  return <WerkenVanLeraar oefeningId={oefening.id} titel={oefening.title} />;
}

interface Rij {
  werk: Schrijfwerk;
  log: Stap[];
  gesprek: Beurt[];
  k: Kengetallen;
}

/** Hoe elk soort tekst eruitziet in de tijdlijn. Getypte tekst blijft gewoon. */
const KLEUR: Record<Soort, string> = {
  t: "",
  p: "bg-amber-100 text-amber-950 rounded-sm",
  v: "underline decoration-sky-600 decoration-2 underline-offset-2",
  a: "bg-violet-100 text-violet-950 rounded-sm",
};

function WerkenVanLeraar({ oefeningId, titel }: { oefeningId: string; titel: string }) {
  const [werken, setWerken] = useState<Schrijfwerk[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [fout, setFout] = useState("");

  useEffect(() => {
    opslag
      .schrijfwerk(oefeningId)
      .then(setWerken)
      .catch(() => setWerken([]));
  }, [oefeningId]);

  const rijen = useMemo<Rij[]>(
    () =>
      (werken ?? []).map((werk) => {
        const log = leesLog(werk.log);
        return { werk, log, gesprek: leesGesprek(werk.gesprek), k: kengetallen(log) };
      }),
    [werken]
  );

  if (werken === null) return null;

  const download = () =>
    downloadCsv(bestandsnaam(titel, "schrijfwerk"), [
      [
        "Naam",
        "Ingediend",
        "Laatst bewaard",
        "Woorden",
        "Schrijftijd (min)",
        "Getypt (%)",
        "Geplakt (%)",
        "Verplaatst (%)",
        "Van de assistent (%)",
        "Vragen aan de assistent",
        "Plakmomenten",
        "Grootste plakmoment (tekens)",
        "Gewist (tekens)",
        "Pauzes van 1 min of langer",
        "Woorden per minuut",
        "Tekst",
      ],
      ...rijen.map(({ werk, k, gesprek }) => [
        werk.naam,
        werk.ingediend ? "ja" : "nee",
        datumTijd(werk.bewaardOp),
        k.woorden,
        Math.round(k.actieveMs / 60_000),
        aandeel(k.getypt, k.tekens),
        aandeel(k.geplakt, k.tekens),
        aandeel(k.verplaatst, k.tekens),
        aandeel(k.vanAssistent, k.tekens),
        aantalVragen(gesprek),
        k.plakmomenten,
        k.grootstePlak,
        k.gewist,
        k.pauzes,
        k.woordenPerMinuut || "",
        werk.tekst,
      ]),
    ]);

  const verwijder = async (werk: Schrijfwerk) => {
    if (!confirm(`Het werk van ${werk.naam} wissen?\n\nDit kan je niet ongedaan maken.`)) return;
    try {
      await opslag.verwijderSchrijfwerk(oefeningId, werk.id);
      setWerken(werken.filter((w) => w.id !== werk.id));
      setFout("");
    } catch {
      setFout("Wissen is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    }
  };

  const wisAlles = async () => {
    const vraag =
      `Het werk van alle ${werken.length} cursisten wissen?\n\n` +
      "Handig voor een nieuwe groep. Download het eerst als je het wil bewaren: dit kan je niet ongedaan maken.";
    if (!confirm(vraag)) return;
    try {
      await opslag.wisSchrijfwerk(oefeningId);
      setWerken([]);
      setOpen(null);
      setFout("");
    } catch {
      setFout("Wissen is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    }
  };

  const ingediend = werken.filter((w) => w.ingediend).length;

  return (
    <section className="max-w-3xl mx-auto border-t border-slate-200 pt-6">
      <div className="flex items-center gap-2">
        <Inbox className="w-4 h-4 text-slate-400" />
        <h2 className="text-sm font-bold text-slate-900 flex-1">
          {werken.length === 0
            ? "Nog niemand is begonnen"
            : `${werken.length} ${werken.length === 1 ? "cursist" : "cursisten"} begonnen, ${ingediend} ingediend`}
        </h2>
      </div>
      <p className="text-xs text-slate-500 mt-1 ml-6">
        Alleen jij ziet dit. Wie nog schrijft, staat er ook bij: het werk komt om de halve minuut binnen.
      </p>

      {werken.length > 0 && (
        <div className="mt-3 ml-6 flex flex-wrap gap-x-4 gap-y-1">
          <button onClick={download} className="text-xs font-bold text-merk-900 hover:underline inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Download voor Excel
          </button>
          <button onClick={wisAlles} className="text-xs font-bold text-slate-600 hover:text-rose-700 inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" />
            Wis alle werk
          </button>
        </div>
      )}

      {fout && (
        <p role="alert" className="mt-3 ml-6 text-xs font-semibold text-rose-800">
          {fout}
        </p>
      )}

      {rijen.length > 0 && (
        <>
          <p className="mt-4 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
            Lees de cijfers als een aanleiding voor een gesprek, niet als een oordeel. Een geplakt stuk kan een
            citaat zijn, een eigen kladversie of een zin uit een vertaalmachine: vraag het na.
          </p>
          <ul className="mt-3 space-y-2">
            {rijen.map((rij) => (
              <li key={rij.werk.id} className="bg-white border border-slate-200 rounded-xl">
                <WerkRij
                  rij={rij}
                  open={open === rij.werk.id}
                  onWissel={() => setOpen(open === rij.werk.id ? null : rij.werk.id)}
                  onVerwijder={() => verwijder(rij.werk)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function WerkRij({
  rij,
  open,
  onWissel,
  onVerwijder,
}: {
  rij: Rij;
  open: boolean;
  onWissel: () => void;
  onVerwijder: () => void;
}) {
  const { werk, log, gesprek, k } = rij;
  const geplakt = aandeel(k.geplakt, k.tekens);
  const vragen = aantalVragen(gesprek);

  return (
    <>
      <button onClick={onWissel} aria-expanded={open} className="w-full text-left px-4 py-3 flex items-start gap-3">
        {open ? (
          <ChevronDown className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
        )}
        <span className="flex-1 min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-bold text-slate-900">{werk.naam}</span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                werk.ingediend ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {werk.ingediend ? "Ingediend" : "Nog bezig"}
            </span>
          </span>
          <span className="block text-xs text-slate-600 mt-1">
            {k.woorden} {k.woorden === 1 ? "woord" : "woorden"} · {alsDuur(k.actieveMs)} geschreven ·{" "}
            <span className={geplakt >= 30 ? "font-bold text-amber-800" : undefined}>{geplakt}% geplakt</span>
            {k.plakmomenten > 0 && ` in ${k.plakmomenten} keer`}
            {vragen > 0 &&
              ` · ${vragen} ${vragen === 1 ? "vraag" : "vragen"} aan de assistent, ${aandeel(k.vanAssistent, k.tekens)}% overgenomen`}
          </span>
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-slate-100">
          <Cijfers k={k} vragen={vragen} />
          {werk.afgekapt && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3">
              Het logboek van deze tekst zat vol. De tijdlijn toont niet alles; de eindtekst hieronder klopt wel.
            </p>
          )}
          {log.length > 0 ? (
            <Tijdlijn log={log} gesprek={gesprek} />
          ) : (
            <p className="text-sm text-slate-500 mt-3">Er is nog niets geschreven.</p>
          )}
          {gesprek.length > 0 && <Gesprek gesprek={gesprek} />}
          {werk.afgekapt && (
            <div className="mt-3">
              <h3 className="text-xs font-bold text-slate-800 mb-1">Eindtekst</h3>
              <p className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-3">
                {werk.tekst}
              </p>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-xs text-slate-500 flex-1">Laatst bewaard op {datumTijd(werk.bewaardOp)}</span>
            <button onClick={onVerwijder} className="text-xs font-bold text-slate-600 hover:text-rose-700 inline-flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              Wis dit werk
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Cijfers({ k, vragen }: { k: Kengetallen; vragen: number }) {
  const cijfers: [label: string, waarde: string][] = [
    ["Woorden", String(k.woorden)],
    ["Schrijftijd", alsDuur(k.actieveMs)],
    ["Zelf getypt", `${aandeel(k.getypt, k.tekens)}%`],
    ["Geplakt", `${aandeel(k.geplakt, k.tekens)}%`],
    ["Grootste plakmoment", k.grootstePlak > 0 ? `${k.grootstePlak} tekens` : "geen"],
    ["Gewist onderweg", `${k.gewist} tekens`],
    ["Pauzes van 1 min of langer", String(k.pauzes)],
    ["Typtempo", k.woordenPerMinuut > 0 ? `${k.woordenPerMinuut} woorden/min` : "te weinig getypt"],
  ];
  if (vragen > 0 || k.vanAssistent > 0) {
    cijfers.push(
      ["Vragen aan de assistent", String(vragen)],
      ["Van de assistent overgenomen", `${aandeel(k.vanAssistent, k.tekens)}%`]
    );
  }
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 mt-3">
      {cijfers.map(([label, waarde]) => (
        <div key={label}>
          <dt className="text-[11px] text-slate-500">{label}</dt>
          <dd className="text-sm font-bold text-slate-900">{waarde}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Moment {
  /** De tijdlijn staat na deze stap. */
  na: number;
  tijd: number;
  tekst: string;
}

/** Een vraag in één regel, voor de lijst van momenten. */
function kort(tekst: string, max = 70): string {
  const plat = tekst.replace(/\s+/g, " ").trim();
  return plat.length > max ? `${plat.slice(0, max - 1)}…` : plat;
}

/**
 * De momenten die een leraar wil terugvinden: plakken, lange pauzes, grote wisbeurten, en
 * wat er aan de assistent gevraagd of van hem overgenomen werd.
 */
function momenten(log: Stap[], gesprek: Beurt[]): Moment[] {
  const lijst: Moment[] = [];
  let vorigEinde: number | null = null;
  log.forEach(([tijd, , gewist, tekst, soort, duur], i) => {
    if (vorigEinde !== null && tijd - vorigEinde >= PAUZE_MS) {
      lijst.push({ na: i, tijd: vorigEinde, tekst: `Pauze van ${alsDuur(tijd - vorigEinde)}` });
    }
    if (soort === "p" && tekst) {
      lijst.push({ na: i + 1, tijd, tekst: `${tekst.length} tekens geplakt of in één keer ingevoegd` });
    }
    if (soort === "a" && tekst) {
      lijst.push({ na: i + 1, tijd, tekst: `${tekst.length} tekens overgenomen van de assistent` });
    }
    if (soort === "v" && tekst) {
      lijst.push({ na: i + 1, tijd, tekst: `${tekst.length} tekens verplaatst binnen de eigen tekst` });
    }
    if (gewist >= 50) {
      lijst.push({ na: i + 1, tijd, tekst: `${gewist} tekens gewist` });
    }
    vorigEinde = tijd + duur;
  });
  for (const [tijd, wie, tekst] of gesprek) {
    if (wie !== "c") continue;
    // De tijdlijn springt naar de tekst zoals ze was toen de vraag gesteld werd.
    const na = log.filter((stap) => stap[0] <= tijd).length;
    lijst.push({ na, tijd, tekst: `Vraag aan de assistent: ${kort(tekst)}` });
  }
  return lijst.sort((a, b) => a.tijd - b.tijd);
}

/** Hoe snel de tijdlijn afspeelt: zoveel stappen per seconde. */
const STAPPEN_PER_SECONDE = 6;

function Tijdlijn({ log, gesprek }: { log: Stap[]; gesprek: Beurt[] }) {
  const [stap, setStap] = useState(log.length);
  const [speelt, setSpeelt] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!speelt) return;
    timer.current = setInterval(() => {
      setStap((s) => {
        if (s >= log.length) {
          setSpeelt(false);
          return s;
        }
        return s + 1;
      });
    }, 1000 / STAPPEN_PER_SECONDE);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [speelt, log.length]);

  const stukken = useMemo(() => speelAf(log, stap), [log, stap]);
  const lijst = useMemo(() => momenten(log, gesprek), [log, gesprek]);
  const metAssistent = gesprek.length > 0 || log.some((stap) => stap[4] === "a");
  const tijd = stap === 0 ? 0 : log[stap - 1][0] + log[stap - 1][5];

  const speel = () => {
    if (stap >= log.length) setStap(0);
    setSpeelt(true);
  };

  return (
    <div className="mt-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={speelt ? () => setSpeelt(false) : speel}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white text-xs font-bold transition-colors"
        >
          {speelt ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {speelt ? "Pauzeer" : "Speel af"}
        </button>
        <input
          type="range"
          min={0}
          max={log.length}
          value={stap}
          onChange={(e) => {
            setSpeelt(false);
            setStap(Number(e.target.value));
          }}
          aria-label="Tijdlijn van de tekst"
          aria-valuetext={`Stap ${stap} van ${log.length}, na ${alsKlok(tijd)}`}
          className="flex-1 accent-merk-800"
        />
        <span className="shrink-0 text-xs font-mono text-slate-600 tabular-nums">{alsKlok(tijd)}</span>
      </div>

      <div
        className="mt-3 min-h-24 text-sm leading-relaxed text-slate-900 whitespace-pre-wrap break-words bg-slate-50 border border-slate-200 rounded-xl p-4"
        aria-label="De tekst op dit moment"
      >
        {stukken.length === 0 ? (
          <span className="text-slate-400">Nog geen tekst op dit moment.</span>
        ) : (
          stukken.map((stuk, i) => (
            <span key={i} className={KLEUR[stuk.soort]}>
              {stuk.tekst}
            </span>
          ))
        )}
      </div>

      <p className="mt-2 text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
        <span>Gewone tekst: zelf getypt</span>
        <span>
          <span className={`${KLEUR.p} px-1`}>Gemarkeerd</span>: geplakt of in één keer ingevoegd
        </span>
        <span>
          <span className={KLEUR.v}>Onderstreept</span>: verplaatst binnen de eigen tekst
        </span>
        {metAssistent && (
          <span>
            <span className={`${KLEUR.a} px-1`}>Paars</span>: overgenomen uit een antwoord van de assistent
          </span>
        )}
      </p>

      {lijst.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-bold text-slate-800 mb-1.5">Opvallende momenten</h3>
          <ul className="space-y-1">
            {lijst.map((moment, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    setSpeelt(false);
                    setStap(moment.na);
                  }}
                  className="w-full text-left text-xs text-slate-700 hover:text-merk-900 flex gap-3 px-2 py-1 rounded-lg hover:bg-slate-50"
                >
                  <span className="font-mono tabular-nums text-slate-500 shrink-0 w-14">{alsKlok(moment.tijd)}</span>
                  <span>{moment.tekst}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Het gesprek met de schrijfassistent, zoals de cursist het voerde. */
function Gesprek({ gesprek }: { gesprek: Beurt[] }) {
  return (
    <details className="mt-4 group">
      <summary className="cursor-pointer text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
        <Bot className="w-3.5 h-3.5 text-violet-700" />
        Gesprek met de assistent ({aantalVragen(gesprek)} {aantalVragen(gesprek) === 1 ? "vraag" : "vragen"})
      </summary>
      <ol className="mt-2 space-y-2">
        {gesprek.map(([tijd, wie, tekst], i) => (
          <li key={i} className="flex gap-3 text-xs">
            <span className="font-mono tabular-nums text-slate-500 shrink-0 w-14 pt-2">{alsKlok(tijd)}</span>
            <p
              className={`flex-1 whitespace-pre-wrap break-words rounded-xl px-3 py-2 ${
                wie === "c" ? "bg-slate-50 border border-slate-200 text-slate-900" : "bg-violet-50 text-violet-950"
              }`}
            >
              <span className="font-bold">{wie === "c" ? "Cursist: " : "Assistent: "}</span>
              {tekst}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}
