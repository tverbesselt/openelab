import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HERVERBIND_NA_MS,
  WAAK_ELKE_MS,
  startWaakhond,
  vingerafdruk,
  type Omgeving,
} from "../../src/lib/opslag/waakhond";

/*
 * De waakhond naast het live volgen: valt de verbinding op een gsm stil, dan moet de
 * cursist de volgende vraag toch zien, zonder te herladen.
 */

type Doc = { fase: string; vraagNr: number };

function opzet(server: { doc: Doc | null }, zichtbaar = true) {
  let wakker: () => void = () => {};
  const omgeving: Omgeving = {
    zichtbaar: () => zichtbaar,
    bijWakker: (bij) => {
      wakker = bij;
      return () => {
        wakker = () => {};
      };
    },
    nu: () => Date.now(),
  };
  const geef = vi.fn();
  const herverbind = vi.fn();
  const haal = vi.fn(async () => server.doc);
  const hond = startWaakhond<Doc>({ haal, geef, herverbind }, omgeving);
  return { hond, geef, herverbind, haal, wakker: () => wakker() };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("waakhond", () => {
  it("geeft de nieuwe vraag door als het live volgen stilviel", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, geef, herverbind } = opzet(server);
    expect(hond.gezien({ fase: "vraag", vraagNr: 0 })).toBe(true);

    // De leraar gaat verder, maar het volgen meldt niets.
    server.doc = { fase: "vraag", vraagNr: 1 };
    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS);

    expect(geef).toHaveBeenCalledWith({ fase: "vraag", vraagNr: 1 });
    expect(herverbind).toHaveBeenCalledTimes(1);
    hond.stop();
  });

  it("doet niets zolang het volgen bijblijft", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, geef, herverbind } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });

    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS * 3);

    expect(geef).not.toHaveBeenCalled();
    expect(herverbind).not.toHaveBeenCalled();
    hond.stop();
  });

  it("laat het volgen een versie die hij al doorgaf niet nog eens doorgeven", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });
    server.doc = { fase: "uitleg", vraagNr: 0 };
    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS);

    // Het volgen haalt achteraf in met dezelfde inhoud: niet opnieuw tonen.
    expect(hond.gezien({ vraagNr: 0, fase: "uitleg" })).toBe(false);
    hond.stop();
  });

  it("kijkt meteen als het scherm terug zichtbaar wordt", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, geef, wakker } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });
    server.doc = { fase: "tussenstand", vraagNr: 0 };

    wakker();
    await vi.advanceTimersByTimeAsync(0);

    expect(geef).toHaveBeenCalledWith({ fase: "tussenstand", vraagNr: 0 });
    hond.stop();
  });

  it("kijkt niet als het scherm verborgen is, of voor het volgen iets doorgaf", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 1 } as Doc | null };
    const verborgen = opzet(server, false);
    verborgen.hond.gezien({ fase: "vraag", vraagNr: 0 });
    const nogNiets = opzet(server);

    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS * 2);

    expect(verborgen.haal).not.toHaveBeenCalled();
    expect(nogNiets.haal).not.toHaveBeenCalled();
    verborgen.hond.stop();
    nogNiets.hond.stop();
  });

  it("verbindt niet vaker opnieuw dan nodig", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, geef, herverbind } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });

    for (let nr = 1; nr <= 3; nr++) {
      server.doc = { fase: "vraag", vraagNr: nr };
      await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS);
    }
    expect(geef).toHaveBeenCalledTimes(3);
    // Na 8, 16 en 24 seconden: de laatste twee vallen binnen de wachttijd na de eerste.
    expect(3 * WAAK_ELKE_MS - WAAK_ELKE_MS).toBeLessThan(HERVERBIND_NA_MS);
    expect(herverbind).toHaveBeenCalledTimes(1);
    hond.stop();
  });

  it("laat een verdwenen document en een mislukte aanvraag aan het volgen over", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, geef, haal } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });

    server.doc = null;
    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS);
    haal.mockRejectedValueOnce(new Error("offline"));
    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS);

    expect(geef).not.toHaveBeenCalled();
    hond.stop();
  });

  it("stopt echt", async () => {
    const server = { doc: { fase: "vraag", vraagNr: 0 } as Doc | null };
    const { hond, haal } = opzet(server);
    hond.gezien({ fase: "vraag", vraagNr: 0 });
    hond.stop();
    await vi.advanceTimersByTimeAsync(WAAK_ELKE_MS * 2);
    expect(haal).not.toHaveBeenCalled();
  });
});

describe("vingerafdruk", () => {
  it("let niet op de volgorde van de velden, wel op die van een lijst", () => {
    expect(vingerafdruk({ a: 1, b: { c: 2, d: 3 } })).toBe(vingerafdruk({ b: { d: 3, c: 2 }, a: 1 }));
    expect(vingerafdruk([1, 2])).not.toBe(vingerafdruk([2, 1]));
  });
});
