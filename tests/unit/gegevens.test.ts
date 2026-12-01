import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOUDBAAR_MS, haalOp, isVerouderd, standVan, vergeetAlles, verouder, zet } from "../../src/lib/gegevens";

/*
 * Het geheugen achter useGegevens: wat onder een sleutel opgehaald is, wanneer het opnieuw
 * moet, en wat er met een fout gebeurt. Het onderdeel zelf (de hook) doet niet meer dan
 * deze functies aanroepen.
 */

let nr = 0;
/** Elke test zijn eigen sleutel: het geheugen leeft zo lang als het tabblad. */
const sleutel = () => `test:${++nr}`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ophalen", () => {
  it("zet de gegevens onder de sleutel", async () => {
    const s = sleutel();
    expect(standVan(s)).toEqual({ data: undefined, fout: undefined });
    expect(isVerouderd(s)).toBe(true);

    await haalOp(s, async () => ["a", "b"]);
    expect(standVan(s).data).toEqual(["a", "b"]);
    expect(isVerouderd(s)).toBe(false);
  });

  it("twee vragen tegelijk voor dezelfde sleutel worden één vraag", async () => {
    const s = sleutel();
    const haal = vi.fn(async () => 1);
    await Promise.all([haalOp(s, haal), haalOp(s, haal)]);
    expect(haal).toHaveBeenCalledTimes(1);
  });

  it("na een minuut is het verouderd, en ook zodra de app iets wegschreef dat het raakt", async () => {
    const s = sleutel();
    await haalOp(s, async () => 1);
    vi.advanceTimersByTime(HOUDBAAR_MS - 1000);
    expect(isVerouderd(s)).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(isVerouderd(s)).toBe(true);

    await haalOp(s, async () => 2);
    expect(isVerouderd(s)).toBe(false);
    verouder("test:");
    expect(isVerouderd(s)).toBe(true);
    // Wat in beeld staat, blijft staan tot er opnieuw opgehaald is.
    expect(standVan(s).data).toBe(2);
  });

  it("verouderen raakt alleen de sleutels met dat voorvoegsel", async () => {
    const s = sleutel();
    await haalOp(s, async () => 1);
    verouder("iets-anders:");
    expect(isVerouderd(s)).toBe(false);
  });
});

describe("een fout", () => {
  it("komt in de stand in plaats van te gooien", async () => {
    const s = sleutel();
    const fout = new Error("geen verbinding");
    await expect(haalOp(s, async () => Promise.reject(fout))).resolves.toBeUndefined();
    expect(standVan(s)).toEqual({ data: undefined, fout });
    expect(isVerouderd(s)).toBe(true);
  });

  it("laat staan wat er al was: oude gegevens zijn beter dan een leeg scherm", async () => {
    const s = sleutel();
    await haalOp(s, async () => "oud");
    await haalOp(s, async () => Promise.reject(new Error("weg")));
    expect(standVan(s).data).toBe("oud");
  });

  it("verdwijnt zodra ophalen weer lukt", async () => {
    const s = sleutel();
    await haalOp(s, async () => Promise.reject(new Error("weg")));
    await haalOp(s, async () => "nieuw");
    expect(standVan(s)).toEqual({ data: "nieuw", fout: undefined });
  });
});

describe("zelf zetten", () => {
  it("zet het resultaat van een eigen wijziging zonder op te halen", () => {
    const s = sleutel();
    zet(s, ["nieuw"]);
    expect(standVan(s).data).toEqual(["nieuw"]);
    expect(isVerouderd(s)).toBe(false);
  });

  it("de stand is telkens een nieuw object, zodat een onderdeel de wijziging ziet", () => {
    const s = sleutel();
    zet(s, 1);
    const eerste = standVan(s);
    expect(standVan(s)).toBe(eerste);
    zet(s, 2);
    expect(standVan(s)).not.toBe(eerste);
  });

  it("alles vergeten maakt elke sleutel weer leeg", async () => {
    const s = sleutel();
    await haalOp(s, async () => 1);
    vergeetAlles();
    expect(standVan(s).data).toBeUndefined();
    expect(isVerouderd(s)).toBe(true);
  });
});
