import { describe, expect, it } from "vitest";
import { CIRCUITS } from "@/werkvormen/race/circuitData";
import { SCHAAL, bochten, lint, middenlijn, naastDeBaan, zaadVan } from "@/werkvormen/race/baan3d";

/** Een vierkant met zijde 100 in de tekening: vier rechte stukken en vier scherpe hoeken. */
const VIERKANT = [150, 50, 250, 50, 250, 150, 150, 150];

describe("het circuit in 3D", () => {
  it("legt de streep op het eerste punt en rijdt in dezelfde richting als de tekening", () => {
    const lijn = middenlijn(VIERKANT);
    const start = lijn.getPointAt(0);
    expect(start.x).toBeCloseTo((150 - 200) * SCHAAL);
    expect(start.z).toBeCloseTo((50 - 100) * SCHAAL);
    expect(start.y).toBe(0);
    // Halverwege de ronde staat de wagen op de overkant van het vierkant.
    const half = lijn.getPointAt(0.5);
    expect(half.x).toBeCloseTo((250 - 200) * SCHAAL, 0);
    expect(half.z).toBeCloseTo((150 - 100) * SCHAAL, 0);
  });

  it("maakt een lint dat plat ligt en naar boven kijkt", () => {
    const lijn = middenlijn(VIERKANT);
    const vorm = lint(lijn, 12, 0.09, 0, 1, 100);
    const plaats = vorm.getAttribute("position");
    expect(plaats.count).toBe(101 * 2);
    expect(vorm.getIndex()!.count).toBe(100 * 6);
    for (let i = 0; i < plaats.count; i++) expect(plaats.getY(i)).toBeCloseTo(0.09);
    // Elke driehoek draait tegen de klok in van bovenaf gezien: anders is het asfalt onzichtbaar.
    const index = vorm.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const omhoog =
        (plaats.getZ(b) - plaats.getZ(a)) * (plaats.getX(c) - plaats.getX(a)) -
        (plaats.getX(b) - plaats.getX(a)) * (plaats.getZ(c) - plaats.getZ(a));
      expect(omhoog).toBeGreaterThanOrEqual(0);
    }
    // De linker- en rechterrand liggen een baanbreedte uit elkaar.
    const breedte = Math.hypot(plaats.getX(20) - plaats.getX(21), plaats.getZ(20) - plaats.getZ(21));
    expect(breedte).toBeCloseTo(12);
  });

  it("legt kerbs in de hoeken en niet op het rechte stuk", () => {
    const stukken = bochten(middenlijn(VIERKANT));
    expect(stukken.length).toBeGreaterThanOrEqual(4);
    const opKerb = (deel: number) => stukken.some(([van, tot]) => deel >= van && deel <= tot);
    // De hoeken liggen op een kwart, de helft en drie kwart van de ronde.
    expect(opKerb(0.25)).toBe(true);
    expect(opKerb(0.5)).toBe(true);
    expect(opKerb(0.125)).toBe(false);
    expect(opKerb(0.375)).toBe(false);
  });

  it("zet nooit een boom op de baan, op geen enkel circuit", () => {
    for (const circuit of CIRCUITS) {
      const lijn = middenlijn(circuit.punten);
      const bomen = naastDeBaan(lijn, 60, zaadVan(circuit.id), 15);
      expect(bomen.length).toBeGreaterThan(20);
      const punten = lijn.getSpacedPoints(600);
      for (const boom of bomen) {
        const dichtst = Math.min(...punten.map((p) => Math.hypot(p.x - boom.x, p.z - boom.z)));
        expect(dichtst).toBeGreaterThan(13.5);
      }
    }
  });

  it("geeft hetzelfde circuit altijd dezelfde bomen", () => {
    const lijn = middenlijn(CIRCUITS[0].punten);
    const een = naastDeBaan(lijn, 20, zaadVan("spa"), 15);
    const twee = naastDeBaan(lijn, 20, zaadVan("spa"), 15);
    expect(een.map((b) => [b.x, b.z])).toEqual(twee.map((b) => [b.x, b.z]));
  });
});
