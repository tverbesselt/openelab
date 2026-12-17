import { describe, expect, it } from "vitest";
import { CIRCUITS, CIRCUIT_BREEDTE, CIRCUIT_HOOGTE } from "@/werkvormen/race/circuitData";
import { circuitVan, circuitVoorLevel, kleinPad, maakBaan } from "@/werkvormen/race/circuits";

describe("de circuits", () => {
  it("begint met Spa, Monza en de Nürburgring", () => {
    expect(CIRCUITS.slice(0, 3).map((c) => c.id)).toEqual(["spa", "monza", "nurburgring"]);
  });

  it("heeft unieke id's en lijnen die binnen de tekening blijven", () => {
    expect(new Set(CIRCUITS.map((c) => c.id)).size).toBe(CIRCUITS.length);
    for (const c of CIRCUITS) {
      expect(c.punten.length % 2).toBe(0);
      expect(c.punten.length).toBeGreaterThan(100);
      for (let i = 0; i < c.punten.length; i += 2) {
        expect(c.punten[i]).toBeGreaterThanOrEqual(0);
        expect(c.punten[i]).toBeLessThanOrEqual(CIRCUIT_BREEDTE);
        expect(c.punten[i + 1]).toBeGreaterThanOrEqual(0);
        expect(c.punten[i + 1]).toBeLessThanOrEqual(CIRCUIT_HOOGTE);
      }
    }
  });
});

describe("het circuit van een level", () => {
  it("geeft bij automatisch elk level het volgende circuit en begint daarna opnieuw", () => {
    expect(circuitVoorLevel(undefined, 0).id).toBe("spa");
    expect(circuitVoorLevel(undefined, 1).id).toBe("monza");
    expect(circuitVoorLevel(undefined, 2).id).toBe("nurburgring");
    expect(circuitVoorLevel(undefined, CIRCUITS.length).id).toBe("spa");
  });

  it("houdt een gekozen circuit voor elk level aan", () => {
    expect(circuitVoorLevel("monza", 0).id).toBe("monza");
    expect(circuitVoorLevel("monza", 7).id).toBe("monza");
  });

  it("valt terug op automatisch bij een circuit dat niet bestaat", () => {
    expect(circuitVan("bestaat-niet")).toBeUndefined();
    expect(circuitVoorLevel("bestaat-niet", 1).id).toBe("monza");
    expect(circuitVoorLevel("auto", 0).id).toBe("spa");
  });
});

describe("de wagen volgt de baan", () => {
  // Een vierkant van 100 bij 100, met de klok mee op het scherm: rechts, omlaag, links, omhoog.
  const vierkant = { punten: [0, 0, 100, 0, 100, 100, 0, 100] };

  it("start en eindigt op de streep", () => {
    const baan = maakBaan(vierkant);
    expect(baan.lengte).toBe(400);
    expect(baan.plaats(0)).toMatchObject({ x: 0, y: 0, hoek: 0 });
    expect(baan.plaats(1)).toMatchObject({ x: 0, y: 0 });
  });

  it("staat na een deel van de ronde op de juiste plaats", () => {
    const baan = maakBaan(vierkant);
    expect(baan.plaats(0.125)).toMatchObject({ x: 50, y: 0, hoek: 0 });
    expect(baan.plaats(0.375)).toMatchObject({ x: 100, y: 50, hoek: 90 });
    expect(baan.plaats(0.625)).toMatchObject({ x: 50, y: 100, hoek: 180 });
    expect(baan.plaats(0.875)).toMatchObject({ x: 0, y: 50, hoek: 270 });
  });

  it("draait door zonder sprong: een hele ronde is 360 graden verder", () => {
    const baan = maakBaan(vierkant);
    expect(baan.plaats(1).hoek - baan.plaats(0).hoek).toBe(360);
    for (const c of CIRCUITS) {
      const echt = maakBaan(c);
      // Een circuit in de vorm van een acht (Suzuka) draait per saldo niet: dan is het verschil 0.
      const rondes = (echt.plaats(1).hoek - echt.plaats(0).hoek) / 360;
      expect(rondes).toBeCloseTo(Math.round(rondes), 6);
      let vorige = echt.plaats(0).hoek;
      for (let i = 1; i <= 400; i++) {
        const hoek = echt.plaats(i / 400).hoek;
        expect(Math.abs(hoek - vorige)).toBeLessThan(180);
        vorige = hoek;
      }
    }
  });

  it("blijft binnen 0 en 1", () => {
    const baan = maakBaan(vierkant);
    expect(baan.plaats(-3)).toEqual(baan.plaats(0));
    expect(baan.plaats(9)).toEqual(baan.plaats(1));
  });

  it("legt kerbs in de bochten, niet op de rechte stukken", () => {
    const baan = maakBaan(vierkant);
    // Vier hoeken van 90 graden: allemaal bocht, dus één doorlopend stuk is er niet.
    expect(baan.bochten.length).toBeGreaterThan(0);
    // Een lang recht stuk: de kerb loopt één punt door na de bocht, het midden blijft vrij.
    const recht = maakBaan({ punten: [0, 0, 50, 0, 100, 0, 150, 0, 200, 0, 100, 80] });
    expect(recht.bochten.length).toBeGreaterThan(0);
    expect(recht.bochten.join("")).toContain("Q50 0");
    expect(recht.bochten.join("")).not.toContain("Q100 0");
  });

  it("tekent een gesloten pad voor elk circuit", () => {
    for (const c of CIRCUITS) {
      const baan = maakBaan(c);
      expect(baan.pad.startsWith("M")).toBe(true);
      expect(baan.pad.endsWith("Z")).toBe(true);
      expect(baan.lengte).toBeGreaterThan(400);
      expect(kleinPad(c, 46, CIRCUIT_BREEDTE, CIRCUIT_HOOGTE).endsWith("Z")).toBe(true);
    }
  });
});
