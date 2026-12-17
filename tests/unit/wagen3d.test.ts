import { describe, expect, it } from "vitest";
import { huid } from "@/werkvormen/race/romp3d";

describe("de huid van de 3D-wagen", () => {
  const sneden = [
    { x: 1, b: 0.1, onder: 0.2, boven: 0.4 },
    { x: 0, b: 0.3, onder: 0.1, boven: 0.7 },
    { x: -1, b: 0.1, onder: 0.2, boven: 0.4 },
  ];

  it("maakt per doorsnede een ring en sluit beide uiteinden", () => {
    const vorm = huid(sneden);
    expect(vorm.getAttribute("position").count).toBe(3 * 28 + 2);
    // Twee stroken van 28 vakken met elk twee driehoeken, plus twee kappen van 28 driehoeken.
    expect(vorm.getIndex()!.count / 3).toBe(2 * 28 * 2 + 2 * 28);
  });

  it("keert de buitenkant naar buiten, anders is de romp onzichtbaar", () => {
    const vorm = huid(sneden, 0.5);
    const plaats = vorm.getAttribute("position");
    const normaal = vorm.getAttribute("normal");
    // De middelste ring: elke normaal wijst weg van de as van de romp (y = 0,4 en z = 0,5).
    for (let i = 28; i < 56; i++) {
      const weg = (plaats.getY(i) - 0.4) * normaal.getY(i) + (plaats.getZ(i) - 0.5) * normaal.getZ(i);
      expect(weg).toBeGreaterThan(0);
    }
  });
});
