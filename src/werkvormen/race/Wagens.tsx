import React, { useMemo } from "react";
import { CIRCUIT_BREEDTE, CIRCUIT_HOOGTE, type CircuitVorm } from "./circuitData";
import { kleinPad, maakBaan } from "./circuits";

/*
 * De piloten en hun wagens. Allemaal verzonnen: geen echte coureurs, teams of logo's.
 * Een piloot kiezen verandert alleen de kleur van je wagen; niemand rijdt tegen iemand anders.
 */

export interface Piloot {
  id: string;
  naam: string;
  team: string;
  nummer: number;
  /** Kleur van de wagen. Donker genoeg voor witte cijfers. */
  kleur: string;
  /** Kleur van de helm en de vleugels. */
  accent: string;
}

export const PILOTEN: Piloot[] = [
  { id: "vos", naam: "Mila Vos", team: "Team Schelde", nummer: 7, kleur: "#216f6d", accent: "#f59e0b" },
  { id: "kaya", naam: "Yusuf Kaya", team: "Racing Linkeroever", nummer: 21, kleur: "#b91c1c", accent: "#f8fafc" },
  { id: "desmet", naam: "Noor De Smet", team: "Havenpijl", nummer: 33, kleur: "#1d4ed8", accent: "#fde047" },
  { id: "rivera", naam: "Tomás Rivera", team: "Scuderia Zuid", nummer: 4, kleur: "#7c3aed", accent: "#a7f3d0" },
  { id: "haddad", naam: "Amira Haddad", team: "Kathedraal GP", nummer: 58, kleur: "#c2410c", accent: "#1e293b" },
  { id: "janssens", naam: "Lars Janssens", team: "Noorderlicht", nummer: 12, kleur: "#334155", accent: "#34b0ad" },
];

export function pilootVan(id: string | undefined): Piloot | undefined {
  return PILOTEN.find((p) => p.id === id);
}

const LIJN = "#0f172a";

/** De wagen van opzij: voor de lijst met piloten en als de garage geen 3D kan tonen. */
export function WagenOpzij({ piloot, className }: { piloot: Piloot; className?: string }) {
  return (
    <svg viewBox="0 0 200 70" className={className} aria-hidden>
      {/* schaduw onder de wagen */}
      <ellipse cx="102" cy="65" rx="88" ry="3" fill={LIJN} opacity="0.12" />
      {/* vloer */}
      <path d="M34 53 H150 L172 56 H34 Z" fill={LIJN} />
      {/* achtervleugel: steun, eindplaat en twee vlakken */}
      <path d="M26 34 L32 34 L36 50 L28 50 Z" fill={LIJN} />
      <path d="M4 8 H30 L32 36 H10 Z" fill={piloot.kleur} stroke={LIJN} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M6 11 H29 L29.4 15 H6.4 Z" fill={piloot.accent} />
      <path d="M8 19 H29.8 L30 22 H8.4 Z" fill={LIJN} opacity="0.55" />
      {/* romp: lage neus, kuip, luchthapper en aflopende motorkap */}
      <path
        d="M196 50 C184 45 166 41 146 38 C132 36 124 34 116 33 L92 33 C90 24 86 15 78 14 C70 13.5 66 17 62 22 C52 27 40 33 30 40 L28 52 H150 C168 53 186 53 196 52 Z"
        fill={piloot.kleur}
        stroke={LIJN}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* neuspunt in de tweede kleur */}
      <path d="M196 50 C190 47.5 184 45.6 178 44.2 L177 52.6 C184 52.8 191 52.6 196 52 Z" fill={piloot.accent} stroke={LIJN} strokeWidth="1" strokeLinejoin="round" />
      {/* vin op de motorkap */}
      <path d="M66 19 C58 23 48 28 38 34 L60 30 Z" fill={piloot.accent} opacity="0.95" />
      {/* zijkast met luchtinlaat */}
      <path d="M118 38 C104 37 84 38 66 41 C56 43 48 46 42 50 H120 Z" fill={LIJN} opacity="0.16" />
      <path d="M118 38 L122 38 L123 50 L119 50 Z" fill={LIJN} />
      {/* luchthapper */}
      <path d="M80 16 C84 17 86.5 20 87.5 24 L83 24 C82.6 21 81.6 18.6 80 16 Z" fill={LIJN} />
      {/* helm met vizier */}
      <circle cx="100" cy="27" r="6.6" fill={piloot.accent} stroke={LIJN} strokeWidth="1.3" />
      <path d="M100.5 24.6 C103.6 24.2 105.8 25 106.6 27.2 L100.8 28.2 Z" fill={LIJN} />
      {/* beugel boven de piloot */}
      <path d="M90 22 C98 19.5 108 20 116 26.5 L119 33" fill="none" stroke={LIJN} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* spiegel */}
      <rect x="119" y="27.5" width="5" height="3.4" rx="1" fill={piloot.kleur} stroke={LIJN} strokeWidth="0.8" />
      {/* nummer */}
      <text x="84" y="48.5" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff" fontFamily="system-ui, sans-serif">
        {piloot.nummer}
      </text>
      {/* voorvleugel met eindplaat */}
      <path d="M172 56 H198 L198 58.5 H172 Z" fill={LIJN} />
      <path d="M176 51.5 L194 54 L194 55.6 L176 54 Z" fill={piloot.accent} stroke={LIJN} strokeWidth="0.6" />
      <path d="M190 47 H198 V59 H186 Z" fill={piloot.kleur} stroke={LIJN} strokeWidth="1" strokeLinejoin="round" />
      {/* wielen: band, gekleurde ring, velg met spaken */}
      {[50, 158].map((x) => (
        <g key={x}>
          <circle cx={x} cy="51" r="13.5" fill="#111418" />
          <circle cx={x} cy="51" r="10.6" fill="none" stroke={piloot.accent} strokeWidth="1.1" />
          <circle cx={x} cy="51" r="7.6" fill="#9aa4b2" stroke={LIJN} strokeWidth="0.8" />
          {[0, 36, 72, 108, 144].map((hoek) => (
            <line key={hoek} x1={x - 7} y1="51" x2={x + 7} y2="51" stroke={LIJN} strokeWidth="1.1" transform={`rotate(${hoek} ${x} 51)`} />
          ))}
          <circle cx={x} cy="51" r="1.9" fill={piloot.accent} stroke={LIJN} strokeWidth="0.6" />
        </g>
      ))}
    </svg>
  );
}

/** De wagen van bovenaf, voor op de baan. Getekend rond (0,0), met de neus naar rechts. */
export function WagenBoven({ piloot }: { piloot: Piloot }) {
  return (
    <g>
      {/* schaduw */}
      <ellipse cx="0.5" cy="1.2" rx="16" ry="7.5" fill={LIJN} opacity="0.18" />
      {/* draagarmen */}
      <g stroke={LIJN} strokeWidth="0.6" strokeLinecap="round">
        <path d="M10.5 -1.2 L8.6 -6 M6.6 -1.8 L8.6 -6 M10.5 1.2 L8.6 6 M6.6 1.8 L8.6 6" />
        <path d="M-7 -2 L-8.6 -6 M-10.6 -1.4 L-8.6 -6 M-7 2 L-8.6 6 M-10.6 1.4 L-8.6 6" />
      </g>
      {/* banden */}
      {[
        [5.4, -8.6, 6.4, 3.1],
        [5.4, 5.5, 6.4, 3.1],
        [-12, -9, 6.8, 3.7],
        [-12, 5.3, 6.8, 3.7],
      ].map(([x, y, b, h]) => (
        <rect key={`${x}${y}`} x={x} y={y} width={b} height={h} rx="1.1" fill="#111418" />
      ))}
      {/* vloer */}
      <path d="M-11 -5.2 L4 -5.2 L7 -2.2 L7 2.2 L4 5.2 L-11 5.2 Z" fill={LIJN} />
      {/* achtervleugel met eindplaten */}
      <rect x="-15.2" y="-5.6" width="3.2" height="11.2" rx="0.6" fill={piloot.accent} stroke={LIJN} strokeWidth="0.5" />
      <path d="M-15.6 -5.9 H-11.4 M-15.6 5.9 H-11.4" stroke={piloot.kleur} strokeWidth="1" strokeLinecap="round" />
      {/* voorvleugel met eindplaten */}
      <path d="M13 -7.6 L15.6 -7.2 L16.2 -2 L16.2 2 L15.6 7.2 L13 7.6 Z" fill={piloot.accent} stroke={LIJN} strokeWidth="0.5" strokeLinejoin="round" />
      <path d="M12.6 -7.8 H16 M12.6 7.8 H16" stroke={piloot.kleur} strokeWidth="0.9" strokeLinecap="round" />
      {/* romp: smalle neus, brede zijkasten, smalle achterkant */}
      <path
        d="M16.6 0 C16.4 -0.9 14 -1.5 9 -2.1 C6.5 -2.5 5.4 -4.6 3 -4.8 L-3.6 -4.6 C-7 -4.2 -9 -2.6 -12.4 -1.5 L-12.4 1.5 C-9 2.6 -7 4.2 -3.6 4.6 L3 4.8 C5.4 4.6 6.5 2.5 9 2.1 C14 1.5 16.4 0.9 16.6 0 Z"
        fill={piloot.kleur}
        stroke={LIJN}
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      {/* motorkap en neuspunt */}
      <path d="M-2.4 0 L-11.8 -0.7 L-11.8 0.7 Z" fill={piloot.accent} />
      <path d="M16.6 0 C16.5 -0.6 15.2 -1 13.4 -1.3 L13.4 1.3 C15.2 1 16.5 0.6 16.6 0 Z" fill={piloot.accent} />
      {/* kuip, helm en beugel */}
      <ellipse cx="1.2" cy="0" rx="3.6" ry="2.1" fill={LIJN} />
      <circle cx="0.4" cy="0" r="1.75" fill={piloot.accent} stroke={LIJN} strokeWidth="0.45" />
      <path d="M-1.8 -2.2 C1.6 -2.5 4 -1.6 4.9 0 C4 1.6 1.6 2.5 -1.8 2.2" fill="none" stroke={LIJN} strokeWidth="0.75" strokeLinecap="round" />
    </g>
  );
}

const BAAN_BREED = 13;

/**
 * Het circuit met de wagen erop. `deel` loopt van 0 (start) tot 1 (terug over de streep):
 * één ronde is het hele level. De baan zegt alleen hoe ver je zelf staat.
 */
export function Baan({
  piloot,
  deel,
  label,
  circuit,
}: {
  piloot: Piloot;
  deel: number;
  label: string;
  circuit: CircuitVorm;
}) {
  const baan = useMemo(() => maakBaan(circuit), [circuit]);
  const start = baan.plaats(0);
  const wagen = baan.plaats(deel);
  const vakje = BAAN_BREED / 6;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${CIRCUIT_BREEDTE} ${CIRCUIT_HOOGTE}`}
        className="w-full h-auto"
        role="img"
        aria-label={`${circuit.naam}. ${label}`}
      >
        <rect width={CIRCUIT_BREEDTE} height={CIRCUIT_HOOGTE} rx="16" fill="#cfe8d2" />
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          {/* de rand naast het asfalt */}
          <path d={baan.pad} stroke="#eef2f6" strokeWidth={BAAN_BREED + 4} />
          {/* kerbs in de bochten: rood met witte blokjes */}
          {baan.bochten.map((d, i) => (
            <g key={i} strokeLinecap="butt">
              <path d={d} stroke="#dc2626" strokeWidth={BAAN_BREED + 6} />
              <path d={d} stroke="#ffffff" strokeWidth={BAAN_BREED + 6} strokeDasharray="3.5 3.5" />
            </g>
          ))}
          <path d={baan.pad} stroke="#3b424d" strokeWidth={BAAN_BREED} />
          <path d={baan.pad} stroke="#f8fafc" strokeWidth="0.7" strokeDasharray="5 7" opacity="0.65" />
        </g>
        {/* De streep (start en finish) met de startvakken erachter. */}
        <g transform={`translate(${start.x} ${start.y}) rotate(${start.hoek})`}>
          {[-7, -14, -21].map((x, i) => (
            <path
              key={x}
              d={`M${x + 3} ${i % 2 ? 1 : -4.5} h-3 v3.5 h3`}
              fill="none"
              stroke="#f8fafc"
              strokeWidth="0.7"
              opacity="0.8"
            />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <React.Fragment key={i}>
              <rect x={i % 2 ? vakje : 0} y={-BAAN_BREED / 2 + i * vakje} width={vakje} height={vakje} fill="#f8fafc" />
              <rect x={i % 2 ? 0 : vakje} y={-BAAN_BREED / 2 + i * vakje} width={vakje} height={vakje} fill="#0f172a" />
            </React.Fragment>
          ))}
        </g>
        <g
          className="transition-transform duration-700 ease-out motion-reduce:transition-none"
          style={{ transform: `translate(${wagen.x}px, ${wagen.y}px) rotate(${wagen.hoek}deg) scale(0.95)` }}
        >
          <WagenBoven piloot={piloot} />
        </g>
      </svg>
      <figcaption className="text-xs text-slate-600 text-center mt-1">
        <span className="font-semibold text-slate-800">{circuit.naam}</span> · {circuit.land} ·{" "}
        {String(circuit.km).replace(".", ",")} km
      </figcaption>
    </figure>
  );
}

const PER_RIJ = 4;
const KLEIN = 46;

/**
 * Het seizoen als kaart: een weg die van circuit naar circuit slingert. Elk vak toont de vorm
 * en de naam van het circuit. Een vlag is een circuit dat je uitreed; je wagen staat bij het
 * circuit dat nu aan de beurt is. De kaart is een overzicht; starten doe je in de lijst eronder.
 */
export function Seizoenskaart({
  piloot,
  klaar,
  volgende,
  circuits,
}: {
  piloot: Piloot;
  /** Per circuit: is het uitgereden? */
  klaar: boolean[];
  /** Het circuit dat aan de beurt is, of -1 als alles uitgereden is. */
  volgende: number;
  /** Per level het circuit waarop het gereden wordt. */
  circuits: CircuitVorm[];
}) {
  const stap = 86;
  const rijHoogte = 78;
  const rijen = Math.ceil(klaar.length / PER_RIJ);
  const breedte = stap * Math.min(PER_RIJ, Math.max(1, klaar.length));
  // Bovenaan blijft plaats voor de wagen boven het eerste circuit.
  const boven = 22;
  const hoogte = rijen * rijHoogte + boven;
  // De weg slingert: een rij loopt naar rechts, de volgende terug naar links.
  const punt = (i: number) => {
    const rij = Math.floor(i / PER_RIJ);
    const kolom = rij % 2 === 0 ? i % PER_RIJ : PER_RIJ - 1 - (i % PER_RIJ);
    return { x: stap / 2 + kolom * stap, y: boven + 24 + rij * rijHoogte };
  };
  const punten = klaar.map((_, i) => punt(i));
  const weg = punten.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  const gedaan = klaar.filter(Boolean).length;
  const vormen = useMemo(
    () => circuits.map((c) => kleinPad(c, KLEIN, CIRCUIT_BREEDTE, CIRCUIT_HOOGTE)),
    [circuits]
  );

  return (
    <svg
      viewBox={`0 0 ${breedte} ${hoogte}`}
      className="w-full h-auto mx-auto"
      style={{ maxWidth: breedte * 1.5 }}
      role="img"
      aria-label={`Het seizoen: ${gedaan} van ${klaar.length} circuits uitgereden.`}
    >
      <path d={weg} fill="none" stroke="#475569" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d={weg} fill="none" stroke="#f8fafc" strokeWidth="0.8" strokeDasharray="5 6" />
      {punten.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <rect
            x="-31"
            y="-20"
            width="62"
            height="40"
            rx="10"
            fill={klaar[i] ? "#d1fae5" : "#ffffff"}
            stroke={i === volgende ? piloot.kleur : klaar[i] ? "#047857" : "#94a3b8"}
            strokeWidth={i === volgende ? 2.5 : 1.2}
          />
          <path
            d={vormen[i]}
            transform={`translate(${-KLEIN / 2} ${-KLEIN / 2})`}
            fill="none"
            stroke={klaar[i] ? "#065f46" : "#334155"}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="-27" cy="-17" r="7.5" fill={klaar[i] ? "#047857" : "#334155"} />
          <text x="-27" y="-14" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#ffffff" fontFamily="system-ui, sans-serif">
            {i + 1}
          </text>
          <text y="31" textAnchor="middle" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="system-ui, sans-serif">
            {circuits[i]?.naam}
          </text>
          {klaar[i] && (
            <g transform="translate(22 -30)">
              <rect width="1.5" height="13" fill="#0f172a" />
              <path d="M1.5 0 h9 l-2.5 3.5 l2.5 3.5 h-9 z" fill="#047857" />
            </g>
          )}
        </g>
      ))}
      {volgende >= 0 && punten[volgende] && (
        <g transform={`translate(${punten[volgende].x} ${punten[volgende].y - 33}) scale(1.05)`}>
          <WagenBoven piloot={piloot} />
        </g>
      )}
    </svg>
  );
}
