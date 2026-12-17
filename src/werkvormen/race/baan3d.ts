import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3, type Curve } from "three";
import { CIRCUIT_BREEDTE, CIRCUIT_HOOGTE } from "./circuitData";

/*
 * Het rekenwerk voor het circuit in 3D: de lijn van het circuit als kromme, het asfalt als
 * lint langs die kromme, waar de kerbs liggen en waar bomen kunnen staan. Alleen meetkunde,
 * zonder scherm: daardoor is het los te testen.
 *
 * De tekening van 400 bij 200 ligt plat op de grond: x blijft x, y wordt z. Van bovenaf
 * gezien is het dus hetzelfde circuit als in het bovenaanzicht.
 */

/** Hoeveel groter de wereld is dan de tekening. Bij 1,5 past een baan van 12 breed overal. */
export const SCHAAL = 1.5;

/** De lijn van het circuit als gesloten kromme. Deel 0 is de streep. */
export function middenlijn(punten: number[]): CatmullRomCurve3 {
  const p: Vector3[] = [];
  for (let i = 0; i + 1 < punten.length; i += 2) {
    p.push(new Vector3((punten[i] - CIRCUIT_BREEDTE / 2) * SCHAAL, 0, (punten[i + 1] - CIRCUIT_HOOGTE / 2) * SCHAAL));
  }
  const lijn = new CatmullRomCurve3(p, true, "centripetal");
  // Fijn genoeg om de wagen gelijkmatig over de lijn te laten rijden.
  lijn.arcLengthDivisions = 2400;
  return lijn;
}

/** De richting dwars op de rijrichting, plat op de grond: links van de wagen. */
export function dwars(lijn: Curve<Vector3>, deel: number, uit = new Vector3()): Vector3 {
  const t = lijn.getTangentAt(deel);
  return uit.set(-t.z, 0, t.x).normalize();
}

/**
 * Een plat lint langs de lijn, van `van` tot `tot` (delen van de ronde). De bovenkant kijkt
 * omhoog. In de uv loopt u mee in wereldmaat (voor strepen) en v van links (0) naar rechts (1).
 */
export function lint(
  lijn: Curve<Vector3>,
  breedte: number,
  hoogte: number,
  van = 0,
  tot = 1,
  stukkenPerRonde = 800
): BufferGeometry {
  const n = Math.max(1, Math.round(stukkenPerRonde * (tot - van)));
  const lengte = lijn.getLength();
  const plaats: number[] = [];
  const normaal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const d = new Vector3();
  for (let i = 0; i <= n; i++) {
    const deel = Math.min(1, van + ((tot - van) * i) / n);
    const p = lijn.getPointAt(deel);
    dwars(lijn, deel, d).multiplyScalar(breedte / 2);
    plaats.push(p.x + d.x, hoogte, p.z + d.z, p.x - d.x, hoogte, p.z - d.z);
    normaal.push(0, 1, 0, 0, 1, 0);
    uv.push(deel * lengte, 0, deel * lengte, 1);
    if (i < n) {
      const a = 2 * i;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const vorm = new BufferGeometry();
  vorm.setAttribute("position", new Float32BufferAttribute(plaats, 3));
  vorm.setAttribute("normal", new Float32BufferAttribute(normaal, 3));
  vorm.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  vorm.setIndex(index);
  return vorm;
}

/**
 * De stukken van de ronde waar de bocht scherper is dan `straal`: daar liggen de kerbs.
 * Elk stuk is [van, tot] in delen van de ronde; een bocht over de streep valt in twee stukken.
 */
export function bochten(lijn: Curve<Vector3>, straal = 45, stappen = 400): [number, number][] {
  const lengte = lijn.getLength();
  const perStap = lengte / stappen;
  const richting: Vector3[] = [];
  for (let i = 0; i <= stappen; i++) richting.push(lijn.getTangentAt(i / stappen));
  const scherp: boolean[] = [];
  for (let i = 0; i < stappen; i++) scherp.push(richting[i].angleTo(richting[i + 1]) / perStap > 1 / straal);
  // Een kerb begint iets voor de bocht en loopt iets door.
  const breed = scherp.map(
    (s, i) => s || scherp[(i + 1) % stappen] || scherp[(i + stappen - 1) % stappen] || scherp[(i + 2) % stappen]
  );
  const uit: [number, number][] = [];
  let begin = -1;
  for (let i = 0; i <= stappen; i++) {
    if (i < stappen && breed[i]) {
      if (begin < 0) begin = i;
    } else if (begin >= 0) {
      uit.push([begin / stappen, i / stappen]);
      begin = -1;
    }
  }
  return uit;
}

/** Een vaste reeks toevalsgetallen: hetzelfde circuit krijgt altijd dezelfde bomen. */
function toeval(zaad: number) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function zaadVan(tekst: string): number {
  let h = 2166136261;
  for (let i = 0; i < tekst.length; i++) h = Math.imul(h ^ tekst.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Plaatsen voor bomen rond het circuit: overal minstens `afstand` van de lijn, zodat er
 * nooit een boom op de baan staat. In y zit geen hoogte maar de maat van de boom (0 tot 1).
 */
export function naastDeBaan(lijn: Curve<Vector3>, aantal: number, zaad: number, afstand: number): Vector3[] {
  const kans = toeval(zaad);
  const punten = lijn.getSpacedPoints(Math.max(50, Math.round(lijn.getLength() / 4)));
  const rand = 70;
  const halfB = (CIRCUIT_BREEDTE * SCHAAL) / 2 + rand;
  const halfH = (CIRCUIT_HOOGTE * SCHAAL) / 2 + rand;
  const uit: Vector3[] = [];
  const kwadraat = afstand * afstand;
  for (let poging = 0; poging < aantal * 6 && uit.length < aantal; poging++) {
    const x = (kans() * 2 - 1) * halfB;
    const z = (kans() * 2 - 1) * halfH;
    const maat = kans();
    let vrij = true;
    for (const p of punten) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < kwadraat) {
        vrij = false;
        break;
      }
    }
    if (vrij) uit.push(new Vector3(x, maat, z));
  }
  return uit;
}
