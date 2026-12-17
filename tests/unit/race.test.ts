import { describe, expect, it } from "vitest";
import {
  GEKEND,
  afgelegd,
  afstand,
  beoordeel,
  ookJuist,
  keuzesVoor,
  kiesVolgende,
  levelsVan,
  naAntwoord,
  soortVraag,
  stappen,
  beginstand,
  heeftVoortgang,
  woordenUit,
  type Stand,
} from "@/werkvormen/race/logica";
import type { RaceWoord } from "@/lib/types";
import { herhaalbareIds, kaartVoorHerhaling, talenVoorHerhaling } from "@/lib/herhaalkaarten";
import { voorbeelden } from "@/werkvormen/race/voorbeelden";

const woorden = (n: number): RaceWoord[] =>
  Array.from({ length: n }, (_, i) => ({ id: `rw-${i + 1}`, a: `woord${i + 1}`, b: `mot${i + 1}` }));

describe("de levels", () => {
  it("verdeelt de lijst in gelijke stukken", () => {
    expect(levelsVan({ woorden: woorden(30), perLevel: 10 }).map((l) => l.length)).toEqual([10, 10, 10]);
    expect(levelsVan({ woorden: woorden(25), perLevel: 10 }).map((l) => l.length)).toEqual([10, 10, 5]);
  });

  it("schuift een te klein restje bij het vorige level", () => {
    expect(levelsVan({ woorden: woorden(22), perLevel: 10 }).map((l) => l.length)).toEqual([10, 12]);
    expect(levelsVan({ woorden: woorden(3), perLevel: 10 }).map((l) => l.length)).toEqual([3]);
  });
});

describe("de ladder", () => {
  it("telt drie treden: herkennen in beide richtingen en dan schrijven", () => {
    expect(GEKEND).toBe(3);
    expect([0, 1, 2].map(soortVraag)).toEqual(["kiesAB", "kiesBA", "typBA"]);
  });

  it("gaat een trede omhoog bij juist en een omlaag bij fout", () => {
    expect(naAntwoord(0, true)).toBe(1);
    expect(naAntwoord(2, false)).toBe(1);
    expect(naAntwoord(0, false)).toBe(0);
    expect(naAntwoord(GEKEND - 1, true)).toBe(GEKEND);
  });

  it("telt een stand van de oude, langere ladder als gekend", () => {
    const lijst = woorden(4);
    expect(stappen(lijst, { "rw-1": 5, "rw-2": 4 })).toEqual({ gezet: 6, totaal: 12 });
    expect(kiesVolgende(lijst, { "rw-1": 5, "rw-2": 4, "rw-3": 3, "rw-4": 3 }, [])).toBeNull();
  });

  it("telt elke trede mee in de afstand op de baan", () => {
    const lijst = woorden(4);
    expect(afgelegd(lijst, {})).toBe(0);
    expect(afgelegd(lijst, { "rw-1": GEKEND, "rw-2": GEKEND })).toBe(0.5);
    expect(afgelegd(lijst, Object.fromEntries(lijst.map((w) => [w.id, GEKEND])))).toBe(1);
  });

  it("telt elk juist antwoord als een stap in de teller", () => {
    const lijst = woorden(4);
    expect(stappen(lijst, {})).toEqual({ gezet: 0, totaal: 12 });
    // Eén juist antwoord: de teller staat meteen op 1, ook al is nog geen woord gekend.
    expect(stappen(lijst, { "rw-1": naAntwoord(0, true) })).toEqual({ gezet: 1, totaal: 12 });
    expect(stappen(lijst, Object.fromEntries(lijst.map((w) => [w.id, GEKEND])))).toEqual({ gezet: 12, totaal: 12 });
  });
});

describe("het volgende woord", () => {
  const lijst = woorden(4);

  it("neemt eerst wat het laagst staat", () => {
    const stand: Stand = { "rw-1": 2, "rw-2": 2, "rw-3": 1, "rw-4": 2 };
    expect(kiesVolgende(lijst, stand, [])?.id).toBe("rw-3");
  });

  it("laat een woord dat net aan bod kwam even wachten", () => {
    const stand: Stand = { "rw-1": 2, "rw-2": 2, "rw-3": 0, "rw-4": 2 };
    expect(kiesVolgende(lijst, stand, ["rw-1", "rw-3"])?.id).not.toBe("rw-3");
  });

  it("vraagt het laatste open woord gewoon opnieuw", () => {
    const stand: Stand = { "rw-1": GEKEND, "rw-2": GEKEND, "rw-3": 2, "rw-4": GEKEND };
    expect(kiesVolgende(lijst, stand, ["rw-4", "rw-3"])?.id).toBe("rw-3");
  });

  it("geeft niets als alles gekend is", () => {
    expect(kiesVolgende(lijst, Object.fromEntries(lijst.map((w) => [w.id, GEKEND])), [])).toBeNull();
  });
});

describe("de keuzes bij herkennen", () => {
  const zelfde = <T,>(l: T[]) => l;

  it("geeft het juiste antwoord en drie andere, zonder dubbels", () => {
    const lijst = woorden(6);
    const keuzes = keuzesVoor(lijst[0], lijst, lijst, "b", zelfde);
    expect(keuzes).toHaveLength(4);
    expect(keuzes).toContain("mot1");
    expect(new Set(keuzes).size).toBe(4);
  });

  it("zet geen tweede juist antwoord tussen de keuzes", () => {
    const lijst: RaceWoord[] = [
      { id: "1", a: "fiets", b: "vélo" },
      { id: "2", a: "fiets", b: "bicyclette" },
      { id: "3", a: "auto", b: "voiture" },
      { id: "4", a: "trein", b: "train" },
    ];
    expect(keuzesVoor(lijst[0], lijst, lijst, "b", zelfde)).toEqual(["vélo", "voiture", "train"]);
  });
});

describe("de spelling", () => {
  it("telt letters die anders zijn", () => {
    expect(afstand("maison", "maison")).toBe(0);
    expect(afstand("maison", "maisson")).toBe(1);
    expect(afstand("huis", "muis")).toBe(1);
  });

  it("vraagt bij exact elke letter en elk accent", () => {
    expect(beoordeel("École", "école", "exact")).toBe("juist");
    expect(beoordeel("ecole", "école", "exact")).toBe("fout");
    expect(beoordeel("maisson", "maison", "exact")).toBe("fout");
  });

  it("laat bij soepel accenten en een typfout toe, en zegt dat het bijna was", () => {
    expect(beoordeel("école", "école", "soepel")).toBe("juist");
    expect(beoordeel("ecole", "école", "soepel")).toBe("bijna");
    expect(beoordeel("maisson", "maison", "soepel")).toBe("bijna");
    expect(beoordeel("maisssson", "maison", "soepel")).toBe("fout");
  });

  it("laat in een kort woord geen typfout toe", () => {
    expect(beoordeel("muis", "huis", "soepel")).toBe("fout");
  });

  it("aanvaardt elk antwoord dat de leraar met een schuine streep gaf", () => {
    expect(beoordeel("rijwiel", "fiets / rijwiel", "exact")).toBe("juist");
    expect(beoordeel("", "fiets", "soepel")).toBe("fout");
  });
});

describe("woorden uit een lijst", () => {
  it("houdt bij aanpassen het id van een woord dat er al stond", () => {
    const eerst = woordenUit([
      { word: "maison", translation: "huis" },
      { word: "table", translation: "tafel" },
    ]);
    expect(eerst.map((w) => w.id)).toEqual(["rw-1", "rw-2"]);

    const daarna = woordenUit(
      [
        { word: "chaise", translation: "stoel" },
        { word: "table", translation: "tafel" },
      ],
      eerst
    );
    expect(daarna.map((w) => w.id)).toEqual(["rw-3", "rw-2"]);
  });
});

describe("waar een aangemelde cursist begint", () => {
  const leeg = { stand: {} };
  const opAccount = { piloot: "vos", stand: { "rw-1": 5 } };
  const opToestel = { piloot: "kaya", stand: { "rw-1": 2, "rw-2": 5 } };
  const anoniem = { stand: { "rw-3": 1 } };

  it("neemt wat op het account staat, ook als het toestel verder stond", () => {
    expect(beginstand(opAccount, opToestel, anoniem)).toEqual({ voortgang: opAccount, meenemen: false });
    // Een circuit dat elders opnieuw begonnen werd, komt niet vanzelf terug.
    expect(beginstand(leeg, opToestel, anoniem)).toEqual({ voortgang: leeg, meenemen: false });
  });

  it("neemt zonder account-stand mee wat op het toestel stond", () => {
    expect(beginstand(null, opToestel, anoniem)).toEqual({ voortgang: opToestel, meenemen: true });
    expect(beginstand(null, leeg, anoniem)).toEqual({ voortgang: anoniem, meenemen: true });
  });

  it("begint leeg als er nergens iets staat, en stuurt dan niets naar het account", () => {
    expect(beginstand(null, leeg, leeg)).toEqual({ voortgang: leeg, meenemen: false });
    expect(heeftVoortgang(leeg)).toBe(false);
    expect(heeftVoortgang({ piloot: "vos", stand: {} })).toBe(true);
  });
});

describe("een gekend woord in de herhaalplanning", () => {
  it("komt terug als kaart, elke kant in haar eigen taal", () => {
    const race = voorbeelden[0];
    expect(herhaalbareIds(race)).toContain("rw-1");
    expect(kaartVoorHerhaling(race, "rw-1")).toMatchObject({ front: "house", back: "maison" });
    expect(talenVoorHerhaling(race)).toEqual({ voorkant: "en-GB", achterkant: "fr-FR" });
  });
});

describe("woorden met een gedeelde vertaling", () => {
  const zelfde = <T,>(l: T[]) => l;
  const lijst: RaceWoord[] = [
    { id: "1", a: "aangezien", b: "puisque" },
    { id: "2", a: "gezien, aangezien", b: "vu que" },
    { id: "3", a: "aangezien, omdat", b: "comme" },
    { id: "4", a: "omdat", b: "parce que" },
    { id: "5", a: "want", b: "car" },
    { id: "6", a: "maar", b: "mais" },
    { id: "7", a: "dus", b: "donc" },
    { id: "8", a: "wensen (s…)", b: "souhaiter" },
    { id: "9", a: "wensen (d…)", b: "désirer" },
  ];

  it("zet geen woord bij de keuzes dat ook juist is", () => {
    expect(keuzesVoor(lijst[0], lijst, lijst, "b", zelfde)).toEqual(["puisque", "parce que", "car", "mais"]);
    // Andersom: bij "comme" staan "omdat" en "aangezien" niet als foute keuze.
    expect(keuzesVoor(lijst[2], lijst, lijst, "a", zelfde)).toEqual(["aangezien, omdat", "want", "maar", "dus"]);
  });

  it("rekent elk deel goed en laat uitleg tussen haakjes weg", () => {
    expect(beoordeel("omdat", "aangezien, omdat", "exact")).toBe("juist");
    expect(beoordeel("opdat", "opdat, zodat (+ subj.)", "exact")).toBe("juist");
    expect(beoordeel("wensen", "wensen (s…)", "exact")).toBe("juist");
    expect(beoordeel("être la benjamine", "être le/la benjamin(e)", "exact")).toBe("juist");
    expect(beoordeel("la cadette", "être le cadet, la cadette", "exact")).toBe("juist");
    expect(beoordeel("want", "aangezien, omdat", "soepel")).toBe("fout");
  });

  it("rekent een ander woord met dezelfde vertaling goed", () => {
    expect(ookJuist("comme", lijst[0], lijst, "b", "soepel")?.id).toBe("3");
    expect(ookJuist("car", lijst[0], lijst, "b", "soepel")).toBeNull();
    // Met een tip van de leraar is er maar één antwoord bedoeld.
    expect(ookJuist("désirer", lijst[7], lijst, "b", "soepel")).toBeNull();
  });
});
