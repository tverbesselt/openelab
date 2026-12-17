import { CIRCUITS, type CircuitVorm } from "./circuitData";

/*
 * Welk circuit bij welk level hoort, en hoe een wagen de lijn van een circuit volgt.
 * Alleen rekenwerk: de tekening zelf staat in Wagens.tsx.
 */

/** De keuze van de leraar: elk level een ander circuit, of overal hetzelfde. */
export const AUTOMATISCH = "auto";

export function circuitVan(id: string | undefined): CircuitVorm | undefined {
  return CIRCUITS.find((c) => c.id === id);
}

/**
 * Het circuit van een level. Zonder keuze, of met een circuit dat niet meer bestaat, krijgt
 * elk level het volgende uit de lijst; na het laatste begint de lijst opnieuw.
 */
export function circuitVoorLevel(keuze: string | undefined, levelIndex: number): CircuitVorm {
  return circuitVan(keuze) ?? CIRCUITS[((levelIndex % CIRCUITS.length) + CIRCUITS.length) % CIRCUITS.length];
}

export interface Plaats {
  x: number;
  y: number;
  /** Rijrichting in graden, doorlopend geteld: zonder sprong van 180 naar -180. */
  hoek: number;
}

export interface BaanLijn {
  /** De gesloten lijn als SVG-pad, met afgeronde bochten. */
  pad: string;
  /** Stukken van de lijn waar de bocht scherp is: daar liggen de kerbs. */
  bochten: string[];
  lengte: number;
  /** Waar de wagen staat na dit deel van de ronde: 0 is de streep, 1 is terug op de streep. */
  plaats: (deel: number) => Plaats;
}

type Punt = [number, number];

function paren(punten: number[]): Punt[] {
  const uit: Punt[] = [];
  for (let i = 0; i + 1 < punten.length; i += 2) uit.push([punten[i], punten[i + 1]]);
  return uit;
}

const graden = (rad: number) => (rad * 180) / Math.PI;
const rond = (n: number) => Math.round(n * 10) / 10;

/** Vanaf deze knik (in graden per punt) telt een stuk als bocht. */
const BOCHT_VANAF = 13;

export function maakBaan(vorm: Pick<CircuitVorm, "punten">): BaanLijn {
  const p = paren(vorm.punten);
  const n = p.length;
  if (n < 3) {
    const [x, y] = p[0] ?? [0, 0];
    return { pad: "", bochten: [], lengte: 0, plaats: () => ({ x, y, hoek: 0 }) };
  }

  // Per stuk (van punt i naar punt i+1) de lengte en de richting; de richting loopt door.
  const lengtes: number[] = [];
  const hoeken: number[] = [];
  const knik: number[] = [];
  let vorige = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % n];
    lengtes.push(Math.hypot(x1 - x0, y1 - y0));
    const ruw = graden(Math.atan2(y1 - y0, x1 - x0));
    const hoek = i === 0 ? ruw : ruw + 360 * Math.round((vorige - ruw) / 360);
    knik.push(i === 0 ? 0 : Math.abs(hoek - vorige));
    hoeken.push(hoek);
    vorige = hoek;
  }
  const eersteRuw = hoeken[0] + 360 * Math.round((vorige - hoeken[0]) / 360);
  knik[0] = Math.abs(eersteRuw - vorige);
  const lengte = lengtes.reduce((som, l) => som + l, 0);

  const plaats = (deel: number): Plaats => {
    const d = Math.min(1, Math.max(0, deel));
    // Terug op de streep staat de wagen in dezelfde richting als bij de start, een ronde verder.
    if (d >= 1) return { x: p[0][0], y: p[0][1], hoek: hoeken[0] + 360 * Math.round((vorige - hoeken[0]) / 360) };
    let rest = d * lengte;
    let i = 0;
    while (i < n - 1 && rest > lengtes[i]) rest -= lengtes[i++];
    const t = lengtes[i] ? rest / lengtes[i] : 0;
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % n];
    return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, hoek: hoeken[i] };
  };

  // Afgeronde lijn: van midden tot midden van elk stuk, met het punt zelf als stuurpunt.
  const mid = (i: number): Punt => {
    const [x0, y0] = p[i % n];
    const [x1, y1] = p[(i + 1) % n];
    return [rond((x0 + x1) / 2), rond((y0 + y1) / 2)];
  };
  const boog = (i: number) => {
    const [mx, my] = mid(i);
    return `Q${p[i % n][0]} ${p[i % n][1]} ${mx} ${my}`;
  };
  const [sx, sy] = mid(n - 1);
  let pad = `M${sx} ${sy}`;
  for (let i = 0; i < n; i++) pad += boog(i);
  pad += "Z";

  // Kerbs: opeenvolgende punten met een scherpe knik vormen samen één bocht.
  // Een kerb begint een punt voor de knik en loopt een punt door, zoals op een echt circuit.
  const hard = knik.map((k) => k >= BOCHT_VANAF);
  const scherp = hard.map((h, i) => h || hard[(i + 1) % n] || hard[(i + n - 1) % n]);
  const bochten: string[] = [];
  // Begin op een punt dat geen bocht is, zodat een bocht over de streep heen niet in twee valt.
  const begin = Math.max(0, scherp.indexOf(false));
  let stuk = "";
  for (let j = 0; j <= n; j++) {
    const i = (begin + j) % n;
    if (j < n && scherp[i]) {
      if (!stuk) {
        const [mx, my] = mid(i + n - 1);
        stuk = `M${mx} ${my}`;
      }
      stuk += boog(i);
    } else if (stuk) {
      bochten.push(stuk);
      stuk = "";
    }
  }

  return { pad, bochten, lengte, plaats };
}

/** De lijn klein getekend, bijvoorbeeld voor de seizoenskaart: past in een vak van `maat` breed. */
export function kleinPad(vorm: Pick<CircuitVorm, "punten">, maat: number, breedte: number, hoogte: number): string {
  const s = maat / breedte;
  const dy = (maat - hoogte * s) / 2;
  const p = paren(vorm.punten);
  if (p.length === 0) return "";
  return p.map(([x, y], i) => `${i === 0 ? "M" : "L"}${rond(x * s)} ${rond(y * s + dy)}`).join("") + "Z";
}
