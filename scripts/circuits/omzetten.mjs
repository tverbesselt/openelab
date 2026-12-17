// Zet de GeoJSON van bacinger/f1-circuits (MIT) om naar lichte lijnen voor de Woordrace.
// De licentie van de bron staat in LICENTIE-f1-circuits.md.
// Gebruik: node scripts/circuits/omzetten.mjs <f1-circuits.geojson> <uitvoer.ts>
import fs from "node:fs";

const [, , bron, doel] = process.argv;
const KEUZE = [
  ["be-1925", "spa", "Spa-Francorchamps", "België"],
  ["it-1922", "monza", "Monza", "Italië"],
  ["de-1927", "nurburgring", "Nürburgring", "Duitsland"],
  ["nl-1948", "zandvoort", "Zandvoort", "Nederland"],
  ["gb-1948", "silverstone", "Silverstone", "Groot-Brittannië"],
  ["mc-1929", "monaco", "Monaco", "Monaco"],
  ["jp-1962", "suzuka", "Suzuka", "Japan"],
  ["br-1940", "interlagos", "Interlagos", "Brazilië"],
  ["it-1953", "imola", "Imola", "Italië"],
  ["es-1991", "barcelona", "Barcelona", "Spanje"],
  ["de-1932", "hockenheim", "Hockenheim", "Duitsland"],
  ["at-1969", "spielberg", "Spielberg", "Oostenrijk"],
];
const B = 400, H = 200, RAND_X = 24, RAND_Y = 22;

const geo = JSON.parse(fs.readFileSync(bron, "utf8"));
const uit = [];
for (const [bronId, id, naam, land] of KEUZE) {
  const f = geo.features.find((x) => x.properties.id === bronId);
  if (!f) throw new Error("ontbreekt: " + bronId);
  let c = f.geometry.coordinates.map(([lon, lat]) => [lon, lat]);
  const [l0, b0] = c[0];
  const [l1, b1] = c[c.length - 1];
  const dicht = Math.abs(l0 - l1) < 1e-9 && Math.abs(b0 - b1) < 1e-9;
  if (dicht) c = c.slice(0, -1);
  const lat0 = (c.reduce((s, p) => s + p[1], 0) / c.length) * (Math.PI / 180);
  // Vlak maken: oost naar rechts, noord naar boven (y loopt in SVG naar beneden).
  let p = c.map(([lon, lat]) => [lon * Math.cos(lat0), -lat]);
  const grenzen = (q) => {
    const xs = q.map((v) => v[0]), ys = q.map((v) => v[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  let [x0, x1, y0, y1] = grenzen(p);
  // Een hoog circuit ligt op zijn kant: zo vult het de brede tekening.
  const gedraaid = y1 - y0 > x1 - x0;
  if (gedraaid) {
    p = p.map(([x, y]) => [-y, x]);
    [x0, x1, y0, y1] = grenzen(p);
  }
  const s = Math.min((B - 2 * RAND_X) / (x1 - x0), (H - 2 * RAND_Y) / (y1 - y0));
  const dx = (B - (x1 - x0) * s) / 2, dy = (H - (y1 - y0) * s) / 2;
  const punten = p.flatMap(([x, y]) => [
    Math.round(((x - x0) * s + dx) * 10) / 10,
    Math.round(((y - y0) * s + dy) * 10) / 10,
  ]);
  uit.push({ id, naam, land, km: Math.round(f.properties.length / 100) / 10, punten });
  console.log(id, "punten", punten.length / 2, "dicht", dicht, "gedraaid", gedraaid);
}

const regels = uit
  .map(
    (c) =>
      `  {\n    id: ${JSON.stringify(c.id)},\n    naam: ${JSON.stringify(c.naam)},\n    land: ${JSON.stringify(c.land)},\n    km: ${c.km},\n    // prettier-ignore\n    punten: [${c.punten.join(",")}],\n  },`
  )
  .join("\n");

fs.writeFileSync(
  doel,
  `/*
 * De omtrek van echte circuits, als lichte lijnen voor de Woordrace.
 *
 * Bron: github.com/bacinger/f1-circuits (MIT, copyright 2019-2025 Tomislav Bacinger).
 * De lijnen zijn omgezet naar een tekening van ${B} bij ${H}: x en y om de beurt, het eerste punt
 * is de streep. Een hoog circuit ligt een kwartslag gedraaid, zodat het de tekening vult.
 * Niet met de hand aanpassen: dit bestand komt uit een omzetting van de GeoJSON.
 */

export interface CircuitVorm {
  id: string;
  naam: string;
  land: string;
  /** Lengte van het echte circuit in kilometer. */
  km: number;
  /** x en y om de beurt; de lijn sluit vanzelf terug naar het eerste punt. */
  punten: number[];
}

export const CIRCUIT_BREEDTE = ${B};
export const CIRCUIT_HOOGTE = ${H};

export const CIRCUITS: CircuitVorm[] = [
${regels}
];
`
);
