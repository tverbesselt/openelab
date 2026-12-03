"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronDown, ChevronRight, Download, Inbox, Loader2, Pause, Play, Sparkles, Trash2, Users } from "lucide-react";
import { opslag } from "@/lib/opslag";
import { bestandsnaam, datumTijd, downloadCsv } from "@/lib/csv";
import {
  SCHRIJFWERK_BEWAARDAGEN,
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
import {
  feitenVan,
  klasRegel,
  klasoverzicht,
  metNamen,
  momentRegels,
  momenten,
  type Samenvatting,
} from "@/lib/schrijfoverzicht";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase/client";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import type { LeraarProps } from "../soorten";

/*
 * Wat cursisten schreven, voor wie de schrijfopdracht beheert: per cursist de kengetallen,
 * en een tijdlijn die toont hoe de tekst gegroeid is. Was er een schrijfassistent, dan staat
 * het gesprek erbij en heeft wat de cursist ervan overnam een eigen kleur. Bovenaan staat hoe
 * de klas als geheel werkte. Op vraag van de leraar vat een taalmodel het werk van één
 * cursist of van de klas samen; die samenvatting wordt nergens bewaard.
 */

export default function Werken({ oefening }: LeraarProps<"schrijven">) {
  return (
    <WerkenVanLeraar
      oefeningId={oefening.id}
      titel={oefening.title}
      opdracht={oefening.content.schrijfopdracht.opdracht}
    />
  );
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

function WerkenVanLeraar({ oefeningId, titel, opdracht }: { oefeningId: string; titel: string; opdracht: string }) {
  const { isAan } = useInstellingen();
  // Samenvatten gebruikt hetzelfde taalmodel als de schrijfassistent.
  const metAi = isAan("schrijfhulp");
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
        Alleen jij ziet dit. Wie nog schrijft, staat er ook bij: het werk komt om de halve minuut binnen. Een
        werk verdwijnt vanzelf {SCHRIJFWERK_BEWAARDAGEN} dagen nadat de cursist er het laatst aan schreef.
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
          {rijen.length >= 2 && (
            <Klas rijen={rijen} opdracht={opdracht} metAi={metAi} oefeningId={oefeningId} onOpen={setOpen} />
          )}
          <ul className="mt-3 space-y-2">
            {rijen.map((rij) => (
              <li key={rij.werk.id} className="bg-white border border-slate-200 rounded-xl">
                <WerkRij
                  rij={rij}
                  opdracht={opdracht}
                  metAi={metAi}
                  oefeningId={oefeningId}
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
  opdracht,
  metAi,
  oefeningId,
  open,
  onWissel,
  onVerwijder,
}: {
  rij: Rij;
  opdracht: string;
  metAi: boolean;
  oefeningId: string;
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
          {metAi && log.length > 0 && (
            <AiSamenvatting
              sleutel={`${oefeningId}/${werk.id}/${werk.bewaardOp}`}
              knop="Vat samen met AI"
              vraag={() => ({
                soort: "cursist",
                opdracht,
                tekst: werk.tekst,
                feiten: feitenVan(k, gesprek, werk.ingediend),
                momenten: momentRegels(momenten(log, gesprek)),
                gesprek: gesprek.map(([, wie, tekst]) => ({ wie, tekst })),
              })}
            />
          )}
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

/* ── De klas ───────────────────────────────────────────────────────────── */

/** Hoe de eindtekst van een cursist verdeeld is, als één balk. */
const BALK: [kies: (k: Kengetallen) => number, kleur: string, label: string][] = [
  [(k) => k.getypt, "bg-slate-400", "getypt"],
  [(k) => k.geplakt, "bg-amber-400", "geplakt"],
  [(k) => k.verplaatst, "bg-sky-500", "verplaatst"],
  [(k) => k.vanAssistent, "bg-violet-500", "van de assistent"],
];

function Klas({
  rijen,
  opdracht,
  metAi,
  oefeningId,
  onOpen,
}: {
  rijen: Rij[];
  opdracht: string;
  metAi: boolean;
  oefeningId: string;
  onOpen: (id: string) => void;
}) {
  const klas = useMemo(
    () => klasoverzicht(rijen.map((r) => ({ k: r.k, gesprek: r.gesprek, ingediend: r.werk.ingediend }))),
    [rijen]
  );
  const metAssistent = klas.vragen > 0 || klas.vanAssistent > 0;
  const cijfers: [label: string, waarde: string][] = [
    ["Ingediend", `${klas.ingediend} van ${klas.aantal}`],
    ["Woorden (middelste cursist)", String(klas.woorden)],
    ["Schrijftijd (middelste cursist)", alsDuur(klas.schrijftijdMs)],
    ["Zelf getypt", `${klas.getypt}%`],
    ["Geplakt", `${klas.geplakt}%`],
  ];
  if (metAssistent) {
    cijfers.push(
      ["Van de assistent overgenomen", `${klas.vanAssistent}%`],
      ["Vroegen de assistent iets", `${klas.vroegen} van ${klas.aantal}`],
      ["Vragen aan de assistent", String(klas.vragen)]
    );
  }
  // De laatst bewaarde staat bovenaan in de lijst; hier staat de klas op naam.
  const opNaam = useMemo(() => [...rijen].sort((a, b) => a.werk.naam.localeCompare(b.werk.naam, "nl")), [rijen]);

  return (
    <details className="mt-3 bg-white border border-slate-200 rounded-xl" open>
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-slate-900 inline-flex items-center gap-2">
        <Users className="w-4 h-4 text-slate-400" />
        De klas in één oogopslag
      </summary>
      <div className="px-4 pb-4 border-t border-slate-100">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 mt-3">
          {cijfers.map(([label, waarde]) => (
            <div key={label}>
              <dt className="text-[11px] text-slate-500">{label}</dt>
              <dd className="text-sm font-bold text-slate-900">{waarde}</dd>
            </div>
          ))}
        </dl>

        <table className="w-full mt-4 text-xs">
          <caption className="sr-only">Per cursist: aantal woorden en waar de eindtekst vandaan komt</caption>
          <thead>
            <tr className="text-left text-[11px] text-slate-500">
              <th scope="col" className="font-normal pb-1 pr-3">Cursist</th>
              <th scope="col" className="font-normal pb-1 pr-3 text-right">Woorden</th>
              <th scope="col" className="font-normal pb-1 w-1/2">Waar de tekst vandaan komt</th>
            </tr>
          </thead>
          <tbody>
            {opNaam.map(({ werk, k }) => (
              <tr key={werk.id} className="border-t border-slate-100">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  <button
                    type="button"
                    onClick={() => onOpen(werk.id)}
                    className="font-bold text-merk-900 hover:underline text-left"
                  >
                    {werk.naam}
                  </button>
                </th>
                <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700">{k.woorden}</td>
                <td className="py-1.5">
                  <span
                    className="flex h-2.5 rounded-full overflow-hidden bg-slate-100"
                    role="img"
                    aria-label={BALK.map(([kies, , label]) => `${aandeel(kies(k), k.tekens)}% ${label}`).join(", ")}
                  >
                    {BALK.map(([kies, kleur, label]) => (
                      <span key={label} className={kleur} style={{ width: `${aandeel(kies(k), k.tekens)}%` }} />
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
          {BALK.filter(([, , label]) => metAssistent || label !== "van de assistent").map(([, kleur, label]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${kleur}`} />
              {label}
            </span>
          ))}
        </p>

        {metAi && (
          <AiSamenvatting
            sleutel={`${oefeningId}/klas/${rijen.map((r) => r.werk.bewaardOp).join()}`}
            knop="Vat de klas samen met AI"
            namen={opNaam.map((r) => r.werk.naam)}
            vraag={() => ({
              soort: "klas",
              opdracht,
              cursisten: opNaam.map((r, i) =>
                klasRegel(i + 1, { k: r.k, gesprek: r.gesprek, ingediend: r.werk.ingediend })
              ),
              vragen: opNaam.flatMap((r) => r.gesprek.filter((b) => b[1] === "c").map((b) => b[2])),
            })}
          />
        )}
      </div>
    </details>
  );
}

/* ── Samenvatten met AI ────────────────────────────────────────────────── */

/**
 * Samenvattingen van deze sessie. Ze worden nergens bewaard: wie de pagina opnieuw laadt,
 * vraagt ze opnieuw. De sleutel verandert zodra het werk verandert.
 */
const onthouden = new Map<string, string>();

async function vraagSamenvatting(vraag: Samenvatting): Promise<string> {
  const kop: Record<string, string> = { "Content-Type": "application/json" };
  if (firebaseConfigured) {
    const gebruiker = getFirebaseAuth().currentUser;
    if (!gebruiker) throw new Error("Meld je opnieuw aan om een samenvatting te vragen.");
    kop.Authorization = `Bearer ${await gebruiker.getIdToken()}`;
  }
  const antwoord = await fetch("/api/schrijfsamenvatting", { method: "POST", headers: kop, body: JSON.stringify(vraag) });
  const data = (await antwoord.json().catch(() => ({}))) as { samenvatting?: string; fout?: string };
  if (!antwoord.ok || !data.samenvatting) throw new Error(data.fout ?? "De samenvatting lukte niet. Probeer het opnieuw.");
  return data.samenvatting;
}

function AiSamenvatting({
  sleutel,
  knop,
  vraag,
  namen,
}: {
  sleutel: string;
  knop: string;
  vraag: () => Samenvatting;
  /** Bij de klas: de namen achter "Cursist 1", "Cursist 2", ... Die gaan niet naar OpenAI. */
  namen?: string[];
}) {
  const [tekst, setTekst] = useState(onthouden.get(sleutel) ?? "");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  // Ander werk, of nieuw bewaard werk: de vorige samenvatting klopt niet meer.
  useEffect(() => {
    setTekst(onthouden.get(sleutel) ?? "");
    setFout("");
  }, [sleutel]);

  const vatSamen = async () => {
    setBezig(true);
    setFout("");
    try {
      const ruw = await vraagSamenvatting(vraag());
      const klaar = namen ? metNamen(ruw, namen) : ruw;
      onthouden.set(sleutel, klaar);
      setTekst(klaar);
    } catch (e) {
      setFout(e instanceof Error ? e.message : "De samenvatting lukte niet. Probeer het opnieuw.");
    } finally {
      setBezig(false);
    }
  };

  return (
    <div className="mt-4">
      {tekst ? (
        <div className="bg-violet-50 border border-violet-200 rounded-xl p-3">
          <h3 className="text-xs font-bold text-violet-950 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Samenvatting door AI
          </h3>
          <p className="mt-1.5 text-sm text-slate-900 whitespace-pre-wrap">{tekst}</p>
          <p className="mt-2 text-[11px] text-slate-600">
            Een taalmodel schreef dit op basis van de cijfers en het gesprek hierboven. Het kan zich vergissen:
            kijk zelf na wat je wil gebruiken. De samenvatting wordt niet bewaard.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={vatSamen}
          disabled={bezig}
          className="text-xs font-bold text-violet-900 hover:underline disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          {bezig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {bezig ? "Bezig met samenvatten ..." : knop}
        </button>
      )}
      {fout && (
        <p role="alert" className="mt-2 text-xs font-semibold text-rose-800">
          {fout}
        </p>
      )}
    </div>
  );
}
