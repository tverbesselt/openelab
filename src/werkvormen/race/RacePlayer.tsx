"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Flag, RotateCcw, Volume2, XCircle } from "lucide-react";
import type { DidacticConfig, RaceWoord, Woordrace } from "@/lib/types";
import { STANDAARD_TAAL, spraakBeschikbaar, spreekUit, taalLabel, zwijg } from "@/lib/spraak";
import dynamic from "next/dynamic";
import type { CircuitVorm } from "./circuitData";
import { circuitVoorLevel } from "./circuits";
import { Baan, PILOTEN, Seizoenskaart, WagenOpzij, pilootVan, type Piloot } from "./Wagens";
import { opslag } from "@/lib/opslag";
import {
  GEKEND,
  aantalGekend,
  beginstand,
  afgelegd,
  beoordeel,
  bewaarVoortgang,
  goedeAntwoorden,
  keuzesVoor,
  kiesVolgende,
  leesVoortgang,
  levelsVan,
  naAntwoord,
  ookJuist,
  soortVraag,
  stappen,
  tredeVan,
  type Oordeel,
  type Stand,
  type Trede,
  type Voortgang,
} from "./logica";

// three.js zit alleen in deze stukken: het laadt pas als de garage of het circuit in 3D
// opengaat, en nooit op de server.
const Garage3D = dynamic(() => import("./Garage3D"), {
  ssr: false,
  loading: () => <p className="text-sm text-slate-600">De garage gaat open ...</p>,
});
const Circuit3D = dynamic(() => import("./Circuit3D"), {
  ssr: false,
  loading: () => <p className="text-sm text-slate-600">Het circuit wordt opgebouwd ...</p>,
});

/** Wat de cursist koos om naar te kijken tijdens de rit; geldt voor dit toestel. */
const BEELD_SLEUTEL = "openelab:race:beeld";
type Beeld = "3d" | "plat";

/**
 * De baan tijdens de rit: in 3D met de camera achter de wagen, of van bovenaf. De cursist
 * wisselt zelf; lukt 3D niet op dit toestel, dan blijft het bovenaanzicht staan.
 */
function RitBeeld({ piloot, deel, label, circuit }: { piloot: Piloot; deel: number; label: string; circuit: CircuitVorm }) {
  // Pas na het laden weten we wat de cursist eerder koos; tot dan blijft het vak leeg.
  const [beeld, setBeeld] = useState<Beeld | null>(null);
  const [kan3d, setKan3d] = useState(true);
  useEffect(() => {
    let keuze: string | null = null;
    try {
      keuze = window.localStorage.getItem(BEELD_SLEUTEL);
    } catch {
      /* geen opslag: dan geldt de standaard */
    }
    setBeeld(keuze === "plat" ? "plat" : "3d");
  }, []);
  const kies = (nieuw: Beeld) => {
    setBeeld(nieuw);
    try {
      window.localStorage.setItem(BEELD_SLEUTEL, nieuw);
    } catch {
      /* de keuze geldt dan alleen voor nu */
    }
  };

  const in3d = beeld === "3d" && kan3d;
  return (
    <div>
      {beeld === null ? (
        <div className="aspect-[2/1] rounded-2xl bg-slate-100" aria-hidden />
      ) : in3d ? (
        <figure>
          <div className="aspect-[2/1] rounded-2xl overflow-hidden bg-sky-100 flex items-center justify-center">
            <Circuit3D piloot={piloot} deel={deel} label={label} circuit={circuit} onMislukt={() => setKan3d(false)} />
          </div>
          <figcaption className="text-xs text-slate-600 text-center mt-1">
            <span className="font-semibold text-slate-800">{circuit.naam}</span> · {circuit.land} ·{" "}
            {String(circuit.km).replace(".", ",")} km
          </figcaption>
        </figure>
      ) : (
        <Baan piloot={piloot} deel={deel} label={label} circuit={circuit} />
      )}
      {kan3d && beeld !== null && (
        <p className="text-center mt-1">
          <button
            type="button"
            onClick={() => kies(in3d ? "plat" : "3d")}
            className="text-xs text-slate-600 underline hover:text-slate-900"
          >
            {in3d ? "Toon het circuit van bovenaf" : "Toon het circuit in 3D"}
          </button>
        </p>
      )}
    </div>
  );
}

interface Vraag {
  woord: RaceWoord;
  soort: Trede;
  /** Bij een herkenvraag: de keuzes. Leeg bij typen. */
  keuzes: string[];
}

interface Uitslag {
  oordeel: Oordeel;
  gegeven: string;
  /** De cursist typte een ander woord uit de lijst dat hier even goed past. */
  ookJuist?: boolean;
}

const KNOP =
  "inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-merk focus-visible:ring-offset-2";
const KNOP_STIL =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm transition-colors";

export function RacePlayer({
  oefeningId,
  race,
  didacticConfig,
  gebruikerId,
  wacht = false,
  onGekend,
}: {
  oefeningId: string;
  race: Woordrace;
  didacticConfig?: DidacticConfig;
  /** Wie aangemeld is, vindt zijn voortgang op elk toestel terug. Leeg: alleen op dit toestel. */
  gebruikerId?: string;
  /** Nog niet geweten of er iemand aangemeld is: wacht met de voortgang te laden. */
  wacht?: boolean;
  /** Een woord heeft de hele ladder gehad: de oefenpagina plant wanneer het terugkomt. */
  onGekend?: (woordId: string) => void;
}) {
  const taalA = didacticConfig?.spraakTaal ?? STANDAARD_TAAL;
  const taalB = didacticConfig?.betekenisTaal ?? STANDAARD_TAAL;
  const levels = useMemo(() => levelsVan(race), [race]);

  // De voortgang laadt pas na het eerste beeld, zoals de server het tekende: van het account
  // voor wie aangemeld is, anders van het toestel.
  const [voortgang, setVoortgang] = useState<Voortgang | null>(null);
  const [metSpraak, setMetSpraak] = useState(false);
  useEffect(() => {
    setMetSpraak(spraakBeschikbaar());
    return zwijg;
  }, []);
  useEffect(() => {
    if (wacht) return;
    if (!gebruikerId) {
      setVoortgang(leesVoortgang(oefeningId));
      return;
    }
    let actief = true;
    const opToestel = leesVoortgang(oefeningId, gebruikerId);
    opslag
      .raceVoortgang(gebruikerId, oefeningId)
      .then((opAccount) => {
        if (!actief) return;
        const begin = beginstand(opAccount, opToestel, leesVoortgang(oefeningId));
        setVoortgang(begin.voortgang);
        bewaarVoortgang(oefeningId, begin.voortgang, gebruikerId);
        if (begin.meenemen) opslag.bewaarRaceVoortgang(gebruikerId, oefeningId, begin.voortgang).catch(() => {});
      })
      .catch(() => {
        // Geen verbinding: rijd verder met wat op dit toestel stond.
        if (actief) setVoortgang(opToestel);
      });
    return () => {
      actief = false;
    };
  }, [oefeningId, gebruikerId, wacht]);

  const [scherm, setScherm] = useState<"seizoen" | "garage" | "rit" | "finish">("seizoen");
  const [levelIndex, setLevelIndex] = useState(0);
  const [vraag, setVraag] = useState<Vraag | null>(null);
  const [uitslag, setUitslag] = useState<Uitslag | null>(null);
  const recent = useRef<string[]>([]);
  // Telt de vragen: twee keer hetzelfde woord op dezelfde trede is toch een nieuwe kaart.
  const [beurt, setBeurt] = useState(0);

  const bewaar = useCallback(
    (nieuw: Voortgang) => {
      setVoortgang(nieuw);
      bewaarVoortgang(oefeningId, nieuw, gebruikerId);
      // Lukt het account niet, dan staat de stand nog op het toestel.
      if (gebruikerId) opslag.bewaarRaceVoortgang(gebruikerId, oefeningId, nieuw).catch(() => {});
    },
    [oefeningId, gebruikerId]
  );

  const stelVraag = useCallback(
    (index: number, stand: Stand) => {
      const level = levels[index] ?? [];
      const woord = kiesVolgende(level, stand, recent.current);
      setUitslag(null);
      if (!woord) {
        setVraag(null);
        setScherm("finish");
        return;
      }
      const soort = soortVraag(tredeVan(stand, woord.id));
      const keuzes =
        soort === "kiesAB"
          ? keuzesVoor(woord, level, race.woorden, "b")
          : soort === "kiesBA"
            ? keuzesVoor(woord, level, race.woorden, "a")
            : [];
      recent.current = [...recent.current.slice(-20), woord.id];
      setVraag({ woord, soort, keuzes });
      setBeurt((n) => n + 1);
      setScherm("rit");
    },
    [levels, race.woorden]
  );

  if (!voortgang) return <p className="text-sm text-slate-600 text-center py-10">Je wagen komt uit de garage ...</p>;

  const piloot = pilootVan(voortgang.piloot);
  if (!piloot || scherm === "garage") {
    return (
      <Garage
        gekozen={piloot}
        onKies={(p) => {
          bewaar({ ...voortgang, piloot: p.id });
          setScherm("seizoen");
        }}
      />
    );
  }

  const start = (index: number, opnieuw = false) => {
    let stand = voortgang.stand;
    if (opnieuw) {
      stand = { ...stand };
      for (const w of levels[index]) delete stand[w.id];
      bewaar({ ...voortgang, stand });
    }
    recent.current = [];
    setLevelIndex(index);
    stelVraag(index, stand);
  };

  if (scherm === "seizoen" || !levels[levelIndex]) {
    return (
      <Seizoen
        piloot={piloot}
        levels={levels}
        stand={voortgang.stand}
        onStart={start}
        onGarage={() => setScherm("garage")}
        opAccount={!!gebruikerId}
        circuitKeuze={race.circuit}
      />
    );
  }

  const level = levels[levelIndex];
  const gekend = aantalGekend(level, voortgang.stand);
  const circuit = circuitVoorLevel(race.circuit, levelIndex);
  const teller = stappen(level, voortgang.stand);

  if (scherm === "finish" || !vraag) {
    const volgende = levels.findIndex((l, i) => i > levelIndex && aantalGekend(l, voortgang.stand) < l.length);
    return (
      <div className="max-w-xl mx-auto text-center u-pop">
        <RitBeeld piloot={piloot} deel={1} label="Je wagen staat over de finish." circuit={circuit} />
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mt-4">
          <Flag className="w-8 h-8 mx-auto text-merk-800 mb-2" aria-hidden />
          <h2 className="text-xl font-extrabold text-slate-900">Over de finish</h2>
          <p className="text-sm text-slate-700 mt-1 mb-5">
            Je kent de {level.length} woorden van {circuit.naam}: je herkent ze in beide richtingen
            en schrijft ze zelf.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {volgende !== -1 && (
              <button type="button" autoFocus onClick={() => start(volgende)} className={KNOP}>
                <span>Naar circuit {volgende + 1}</span>
                <ArrowRight className="w-4 h-4" aria-hidden />
              </button>
            )}
            <button type="button" onClick={() => setScherm("seizoen")} className={KNOP_STIL}>
              Terug naar het overzicht
            </button>
          </div>
        </div>
      </div>
    );
  }

  const antwoord = (gegeven: string) => {
    if (uitslag) return;
    const naarB = vraag.soort === "kiesAB";
    const doel = naarB ? vraag.woord.b : vraag.woord.a;
    const typen = vraag.soort === "typBA";
    let oordeel: Oordeel = typen ? beoordeel(gegeven, doel, race.spelling) : gegeven === doel ? "juist" : "fout";
    // Twee woorden met dezelfde vertaling: het andere woord typen is geen fout.
    const ander = typen && oordeel === "fout" ? ookJuist(gegeven, vraag.woord, race.woorden, "a", race.spelling) : null;
    if (ander) oordeel = "juist";
    const trede = tredeVan(voortgang.stand, vraag.woord.id);
    const nieuweTrede = naAntwoord(trede, oordeel !== "fout");
    const stand = { ...voortgang.stand, [vraag.woord.id]: nieuweTrede };
    bewaar({ ...voortgang, stand });
    if (nieuweTrede >= GEKEND && trede < GEKEND) onGekend?.(vraag.woord.id);
    setUitslag({ oordeel, gegeven, ookJuist: !!ander });
  };

  return (
    <div className="max-w-xl mx-auto">
      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
        <span className="font-semibold">
          Circuit {levelIndex + 1} van {levels.length} · {piloot.naam}
        </span>
        <button type="button" onClick={() => setScherm("seizoen")} className="underline hover:text-slate-900">
          Stop voor nu
        </button>
      </div>
      <RitBeeld
        piloot={piloot}
        deel={afgelegd(level, voortgang.stand)}
        circuit={circuit}
        label={`Je wagen staat op ${Math.round(afgelegd(level, voortgang.stand) * 100)} procent van de ronde.`}
      />
      <div className="mb-4">
        <div
          className="h-2 rounded-full bg-slate-200 overflow-hidden"
          role="progressbar"
          aria-label="Hoe ver je in dit circuit staat"
          aria-valuemin={0}
          aria-valuemax={teller.totaal}
          aria-valuenow={teller.gezet}
        >
          <div
            className="h-full rounded-full bg-merk transition-all duration-500"
            style={{ width: `${(teller.gezet / Math.max(1, teller.totaal)) * 100}%` }}
          />
        </div>
        <p className="text-xs text-slate-600 text-center mt-1.5" aria-live="polite">
          <strong className="text-slate-900">
            Stap {teller.gezet} van {teller.totaal}
          </strong>{" "}
          tot de finish · {gekend} van {level.length} woorden helemaal gekend
        </p>
      </div>

      <VraagKaart
        key={beurt}
        vraag={vraag}
        uitslag={uitslag}
        taalA={taalA}
        taalB={taalB}
        metSpraak={metSpraak}
        onAntwoord={antwoord}
        onVerder={() => stelVraag(levelIndex, voortgang.stand)}
      />
    </div>
  );
}

/* ── De garage: kies je piloot ─────────────────────────────────────────────── */

function Garage({ gekozen, onKies }: { gekozen?: Piloot; onKies: (p: Piloot) => void }) {
  const [bekeken, setBekeken] = useState<Piloot>(gekozen ?? PILOTEN[0]);
  // Lukt 3D niet op dit toestel, dan tonen we de getekende wagens.
  const [plat, setPlat] = useState(false);

  return (
    <div className="max-w-2xl mx-auto u-fade">
      <h2 className="text-xl font-extrabold text-slate-900 text-center">Kies je piloot</h2>
      <p className="text-sm text-slate-600 text-center mt-1 mb-4">
        Je rijdt alleen, op je eigen tempo. Elk woord dat je kent, brengt je wagen dichter bij de finish.
      </p>

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-slate-200 overflow-hidden">
        <div className="h-56 sm:h-72 flex items-center justify-center">
          {plat ? (
            <WagenOpzij piloot={bekeken} className="w-4/5 max-w-md h-auto" />
          ) : (
            <Garage3D piloot={bekeken} onMislukt={() => setPlat(true)} />
          )}
        </div>
        <div className="bg-white border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-base font-extrabold text-slate-900">{bekeken.naam}</p>
            <p className="text-xs text-slate-600">
              {bekeken.team} · nr. {bekeken.nummer}
              {!plat && " · sleep om de wagen te draaien"}
            </p>
          </div>
          <button type="button" onClick={() => onKies(bekeken)} className={KNOP}>
            <span>Rijd met {bekeken.naam.split(" ")[0]}</span>
            <ArrowRight className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
        {PILOTEN.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setBekeken(p)}
              aria-pressed={bekeken.id === p.id}
              className={`w-full flex items-center gap-2 rounded-xl border bg-white p-2 text-left transition-colors hover:border-merk-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-merk ${
                bekeken.id === p.id ? "border-merk-800 ring-2 ring-merk/40" : "border-slate-300"
              }`}
            >
              <WagenOpzij piloot={p} className="w-16 shrink-0 h-auto" />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 truncate">{p.naam}</span>
                <span className="block text-xs text-slate-600 truncate">{p.team}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Het seizoen: alle circuits ────────────────────────────────────────────── */

function Seizoen({
  piloot,
  levels,
  stand,
  onStart,
  onGarage,
  opAccount,
  circuitKeuze,
}: {
  /** Eén vast circuit, of niets voor elk level een ander. */
  circuitKeuze: string | undefined;
  /** De voortgang staat op het account, niet alleen op dit toestel. */
  opAccount: boolean;
  piloot: Piloot;
  levels: RaceWoord[][];
  stand: Stand;
  onStart: (index: number, opnieuw?: boolean) => void;
  onGarage: () => void;
}) {
  const totaal = levels.reduce((som, l) => som + l.length, 0);
  const gekend = levels.reduce((som, l) => som + aantalGekend(l, stand), 0);
  const eerstvolgende = levels.findIndex((l) => aantalGekend(l, stand) < l.length);
  let teller = 0;

  return (
    <div className="max-w-xl mx-auto u-fade">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-4 mb-4">
        <WagenOpzij piloot={piloot} className="w-28 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">{piloot.naam}</p>
          <p className="text-xs text-slate-600">
            {gekend} van {totaal} woorden gekend
          </p>
          <button type="button" onClick={onGarage} className="text-xs underline text-merk-800 mt-1">
            Andere piloot kiezen
          </button>
        </div>
      </div>

      {levels.length === 0 && <p className="text-sm text-slate-600 text-center">Deze Woordrace heeft nog geen woorden.</p>}

      {levels.length > 1 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 mb-4">
          <Seizoenskaart
            piloot={piloot}
            klaar={levels.map((l) => aantalGekend(l, stand) === l.length)}
            volgende={eerstvolgende}
            circuits={levels.map((_, i) => circuitVoorLevel(circuitKeuze, i))}
          />
        </div>
      )}

      <ol className="space-y-2">
        {levels.map((level, i) => {
          const van = teller + 1;
          teller += level.length;
          const klaar = aantalGekend(level, stand);
          const af = klaar === level.length;
          const bezig = !af && afgelegd(level, stand) > 0;
          return (
            <li
              key={i}
              className={`bg-white rounded-2xl border p-4 flex items-center gap-3 ${
                i === eerstvolgende ? "border-merk-800" : "border-slate-200"
              }`}
            >
              <span
                className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-sm font-extrabold ${
                  af ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700"
                }`}
                aria-hidden
              >
                {af ? <Flag className="w-4 h-4" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">
                  Circuit {i + 1} · {circuitVoorLevel(circuitKeuze, i).naam}
                </p>
                <p className="text-xs text-slate-600">
                  Woorden {van} tot {teller} · {af ? "uitgereden" : `${klaar} van ${level.length} gekend`}
                </p>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full bg-merk transition-all duration-300"
                    style={{ width: `${Math.round(afgelegd(level, stand) * 100)}%` }}
                  />
                </div>
              </div>
              {af ? (
                <button type="button" onClick={() => onStart(i, true)} className={KNOP_STIL}>
                  <RotateCcw className="w-4 h-4" aria-hidden />
                  <span>Nog eens</span>
                </button>
              ) : (
                <button type="button" onClick={() => onStart(i)} className={i === eerstvolgende ? KNOP : KNOP_STIL}>
                  {bezig ? "Rijd verder" : "Start"}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-slate-500 text-center mt-4">
        {opAccount
          ? "Je voortgang staat op je account: je rijdt op elk toestel verder waar je was."
          : "Je voortgang blijft op dit toestel bewaard. Je kan altijd stoppen en later verder rijden."}
      </p>
    </div>
  );
}

/* ── Eén vraag ─────────────────────────────────────────────────────────────── */

const OPDRACHT: Record<Trede, (naar: string) => string> = {
  kiesAB: (naar) => `Kies de vertaling in het ${naar}`,
  kiesBA: (naar) => `Kies de vertaling in het ${naar}`,
  typBA: (naar) => `Schrijf dit in het ${naar}`,
};

function VraagKaart({
  vraag,
  uitslag,
  taalA,
  taalB,
  metSpraak,
  onAntwoord,
  onVerder,
}: {
  vraag: Vraag;
  uitslag: Uitslag | null;
  taalA: string;
  taalB: string;
  metSpraak: boolean;
  onAntwoord: (gegeven: string) => void;
  onVerder: () => void;
}) {
  const { woord, soort } = vraag;
  const naarB = soort === "kiesAB";
  const getoond = naarB ? woord.a : woord.b;
  const taalGetoond = naarB ? taalA : taalB;
  const doel = naarB ? woord.b : woord.a;
  const taalDoel = naarB ? taalB : taalA;
  const typen = soort === "typBA";
  const [getypt, setGetypt] = useState("");

  // Een juist antwoord rijdt vanzelf door. Bij een fout of "bijna" leest de cursist eerst.
  useEffect(() => {
    if (uitslag?.oordeel !== "juist" || uitslag.ookJuist) return;
    const wacht = setTimeout(onVerder, 900);
    return () => clearTimeout(wacht);
    // onVerder verandert bij elke tekening; de wachttijd hangt alleen aan de uitslag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uitslag]);

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center u-pop">
      <p className="text-sm text-slate-600 mb-2">{OPDRACHT[soort](taalLabel(taalDoel))}</p>

      <div className="flex items-center justify-center gap-3 mb-5 min-h-12">
        <p className="text-2xl font-extrabold text-merk-900 break-words" lang={taalGetoond}>
          {getoond}
        </p>
        {metSpraak && (
          <button
            type="button"
            onClick={() => spreekUit(getoond, taalGetoond)}
            aria-label={`Lees voor: ${getoond}`}
            className="shrink-0 w-10 h-10 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-merk-800 flex items-center justify-center"
          >
            <Volume2 className="w-5 h-5" aria-hidden />
          </button>
        )}
      </div>

      {typen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (uitslag) onVerder();
            else if (getypt.trim()) onAntwoord(getypt);
          }}
        >
          <input
            type="text"
            value={getypt}
            readOnly={!!uitslag}
            onChange={(e) => setGetypt(e.target.value)}
            placeholder="Typ je antwoord"
            aria-label={`Typ je antwoord in het ${taalLabel(taalDoel)}`}
            lang={taalDoel}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={120}
            className="w-full text-center text-lg font-bold p-3 rounded-xl bg-white border border-veldrand text-slate-900 placeholder-slate-500 focus:border-merk-800 focus:ring-2 focus:ring-merk/40 focus:outline-none mb-4"
          />
          {!uitslag && (
            <button type="submit" disabled={!getypt.trim()} className={`${KNOP} w-full disabled:opacity-60`}>
              Controleer
            </button>
          )}
        </form>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {vraag.keuzes.map((keuze) => {
            const isJuist = keuze === doel;
            const gekozen = uitslag?.gegeven === keuze;
            const stijl = !uitslag
              ? "border-slate-300 bg-white hover:border-merk-800 hover:bg-merk-50 text-slate-900"
              : isJuist
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : gekozen
                  ? "border-rose-600 bg-rose-50 text-rose-900"
                  : "border-slate-200 bg-white text-slate-500";
            return (
              <button
                key={keuze}
                type="button"
                disabled={!!uitslag}
                onClick={() => onAntwoord(keuze)}
                lang={taalDoel}
                className={`p-3 rounded-xl border text-base font-semibold transition-colors break-words ${stijl}`}
              >
                {keuze}
              </button>
            );
          })}
        </div>
      )}

      {uitslag && (
        <div
          role="status"
          className={`mt-4 p-4 rounded-xl text-sm font-semibold ${
            uitslag.oordeel === "fout" ? "bg-rose-50 text-rose-900" : "bg-emerald-50 text-emerald-900"
          }`}
        >
          <p className="flex items-center justify-center gap-2">
            {uitslag.oordeel === "fout" ? (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden />
            )}
            <span>
              {uitslag.oordeel === "juist" && !uitslag.ookJuist && "Juist"}
              {uitslag.ookJuist && "Ook juist. In deze lijst hoort hier nog een ander woord bij:"}
              {uitslag.oordeel === "bijna" && "Bijna helemaal juist. Let op de spelling:"}
              {uitslag.oordeel === "fout" && "Nog niet. Dit woord komt straks terug."}
            </span>
          </p>
          {(uitslag.oordeel !== "juist" || uitslag.ookJuist) && (
            <p className="mt-2 text-base">
              <span lang={taalGetoond}>{getoond}</span> ={" "}
              <strong lang={taalDoel}>{doel}</strong>
              {metSpraak && (
                <button
                  type="button"
                  onClick={() => spreekUit(goedeAntwoorden(doel)[0], taalDoel)}
                  aria-label={`Lees voor: ${doel}`}
                  className="ml-2 inline-flex items-center justify-center w-8 h-8 rounded-full border border-current/30 align-middle"
                >
                  <Volume2 className="w-4 h-4" aria-hidden />
                </button>
              )}
            </p>
          )}
        </div>
      )}

      {uitslag && (uitslag.oordeel !== "juist" || uitslag.ookJuist) && (
        <button type="button" autoFocus={!typen} onClick={onVerder} className={`${KNOP} w-full mt-4`}>
          <span>Verder</span>
          <ArrowRight className="w-4 h-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
