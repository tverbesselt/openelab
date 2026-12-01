import { describe, expect, it } from "vitest";
import {
  IN_EEN_KEER,
  PAUZE_MS,
  kengetallen,
  leesLog,
  speelAf,
  tekstVan,
  telWoorden,
  verschil,
  voegToe,
  type Soort,
  type Stap,
} from "@/lib/schrijven";

/** Typt een tekst teken per teken, zoals het schrijfvlak dat doorgeeft. */
function typ(log: Stap[], tekst: string, vanaf: number, positie: number, perTeken = 200): number {
  let tijd = vanaf;
  [...tekst].forEach((teken, i) => {
    voegToe(log, tijd, positie + i, 0, teken, "t");
    tijd += perTeken;
  });
  return tijd;
}

describe("het verschil tussen twee versies", () => {
  it("vindt wat erbij kwam, wegging of vervangen werd", () => {
    expect(verschil("hallo", "hallo")).toBeNull();
    expect(verschil("", "a")).toEqual({ positie: 0, gewist: 0, tekst: "a" });
    expect(verschil("hallo wereld", "hallo mooie wereld")).toEqual({ positie: 6, gewist: 0, tekst: "mooie " });
    expect(verschil("hallo wereld", "hallo")).toEqual({ positie: 5, gewist: 7, tekst: "" });
    expect(verschil("een kat", "een hond")).toEqual({ positie: 4, gewist: 3, tekst: "hond" });
  });

  it("raakt niet in de war van herhaalde tekens", () => {
    const v = verschil("aaa", "aaaa");
    expect(v).not.toBeNull();
    expect("aaa".slice(0, v!.positie) + v!.tekst + "aaa".slice(v!.positie + v!.gewist)).toBe("aaaa");
  });
});

describe("het logboek", () => {
  it("voegt doorlopend typen samen tot één stap", () => {
    const log: Stap[] = [];
    typ(log, "Hallo", 0, 0);
    expect(log).toEqual([[0, 0, 0, "Hallo", "t", 800]]);
  });

  it("begint een nieuwe stap na een aarzeling of op een andere plaats", () => {
    const log: Stap[] = [];
    const na = typ(log, "Dag", 0, 0);
    typ(log, "!", na + 5_000, 3);
    typ(log, "O ", na + 6_000, 0);
    expect(log.map((s) => s[3])).toEqual(["Dag", "!", "O "]);
    expect(tekstVan(speelAf(log))).toBe("O Dag!");
  });

  it("voegt doorlopend wissen samen, met de terugtoets en met Delete", () => {
    const log: Stap[] = [];
    typ(log, "abcdef", 0, 0);
    voegToe(log, 5_000, 5, 1, "", "t");
    voegToe(log, 5_200, 4, 1, "", "t");
    voegToe(log, 5_400, 3, 1, "", "t");
    expect(log[1]).toEqual([5_000, 3, 3, "", "t", 400]);
    expect(tekstVan(speelAf(log))).toBe("abc");

    voegToe(log, 9_000, 0, 1, "", "t");
    voegToe(log, 9_100, 0, 1, "", "t");
    expect(log[2]).toEqual([9_000, 0, 2, "", "t", 100]);
    expect(tekstVan(speelAf(log))).toBe("c");
  });

  it("voegt plakken nooit samen met typen", () => {
    const log: Stap[] = [];
    typ(log, "Ik ", 0, 0);
    voegToe(log, 700, 3, 0, "plak dit", "p");
    typ(log, ".", 900, 11);
    expect(log.map((s) => s[4])).toEqual(["t", "p", "t"]);
  });

  it("telt een grote lap in één keer als ingevoegd, ook zonder plakken", () => {
    const log: Stap[] = [];
    voegToe(log, 0, 0, 0, "x".repeat(IN_EEN_KEER), "t");
    voegToe(log, 5_000, IN_EEN_KEER, 0, "woordsuggestie", "t");
    expect(log.map((s) => s[4])).toEqual(["p", "t"]);
  });

  it("leest een bewaard logboek terug en gooit weg wat geen stap is", () => {
    const log: Stap[] = [];
    typ(log, "abc", 0, 0);
    expect(leesLog(JSON.stringify(log))).toEqual(log);
    expect(leesLog("geen json")).toEqual([]);
    expect(leesLog('{"a":1}')).toEqual([]);
    expect(leesLog('[[0,0,0,"a","t",0],[1,2],[0,0,0,"b","x",0]]')).toEqual([[0, 0, 0, "a", "t", 0]]);
  });
});

describe("afspelen", () => {
  const log: Stap[] = [];
  typ(log, "Ik vind ", 0, 0);
  voegToe(log, 10_000, 8, 0, "dat katten leuk zijn", "p");
  typ(log, " en honden ook.", 20_000, 28);
  // Midden in het geplakte stuk een woord vervangen.
  voegToe(log, 40_000, 12, 6, "", "t");
  typ(log, "poezen", 41_000, 12);

  it("bouwt de eindtekst op", () => {
    expect(tekstVan(speelAf(log))).toBe("Ik vind dat poezen leuk zijn en honden ook.");
  });

  it("weet van elk stuk waar het vandaan komt", () => {
    expect(speelAf(log)).toEqual([
      { tekst: "Ik vind ", soort: "t" },
      { tekst: "dat ", soort: "p" },
      { tekst: "poezen", soort: "t" },
      { tekst: " leuk zijn", soort: "p" },
      { tekst: " en honden ook.", soort: "t" },
    ]);
  });

  it("toont de tekst op elk moment", () => {
    expect(tekstVan(speelAf(log, 0))).toBe("");
    expect(tekstVan(speelAf(log, 1))).toBe("Ik vind ");
    expect(tekstVan(speelAf(log, 2))).toBe("Ik vind dat katten leuk zijn");
  });

  it("struikelt niet over een stap die buiten de tekst valt", () => {
    const kapot: Stap[] = [[0, 99, 5, "a", "t", 0], [1, -3, 0, "b", "t", 0]];
    expect(tekstVan(speelAf(kapot))).toBe("ba");
  });
});

describe("de kengetallen", () => {
  it("telt woorden", () => {
    expect(telWoorden("")).toBe(0);
    expect(telWoorden("  een   twee\ndrie ")).toBe(3);
  });

  it("verdeelt de eindtekst over getypt, geplakt en verplaatst", () => {
    const log: Stap[] = [];
    typ(log, "abcd", 0, 0);
    voegToe(log, 3_000, 4, 0, "PLAK", "p");
    voegToe(log, 6_000, 0, 2, "", "t");
    voegToe(log, 6_500, 6, 0, "ab", "v" as Soort);
    const k = kengetallen(log);
    expect(tekstVan(speelAf(log))).toBe("cdPLAKab");
    expect([k.getypt, k.geplakt, k.verplaatst]).toEqual([2, 4, 2]);
    expect(k.plakmomenten).toBe(1);
    expect(k.grootstePlak).toBe(4);
    expect(k.gewist).toBe(2);
  });

  it("telt een lange stilte als pauze, niet als schrijftijd", () => {
    const log: Stap[] = [];
    const na = typ(log, "abc", 0, 0, 1_000);
    typ(log, "def", na + 10_000, 3, 1_000);
    typ(log, "ghi", na + 10_000 + 3_000 + PAUZE_MS, 6, 1_000);
    const k = kengetallen(log);
    expect(k.pauzes).toBe(1);
    // Drie blokken van 2 s typen, plus de korte stilte van 11 s ertussen.
    expect(k.actieveMs).toBe(2_000 + 11_000 + 2_000 + 2_000);
    expect(k.totaleMs).toBeGreaterThan(PAUZE_MS);
  });

  it("geeft pas een tempo als er genoeg getypt is", () => {
    const kort: Stap[] = [];
    typ(kort, "hallo", 0, 0);
    expect(kengetallen(kort).woordenPerMinuut).toBe(0);

    // 600 tekens aan 100 ms per teken: 100 woorden in een minuut.
    const lang: Stap[] = [];
    typ(lang, "abcde ".repeat(100), 0, 0, 100);
    expect(kengetallen(lang).woordenPerMinuut).toBe(100);
  });

  it("geeft nullen voor een leeg logboek", () => {
    const k = kengetallen([]);
    expect([k.woorden, k.actieveMs, k.totaleMs, k.pauzes, k.geplakt]).toEqual([0, 0, 0, 0, 0]);
  });
});
