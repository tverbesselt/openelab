/*
 * Mijn oefeningen: wat een cursist opende en de mappen die hij volgt. Van hem alleen.
 */
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import {
  assertFails,
  assertSucceeds,
  db,
  EMAIL,
  maakBeheerder,
  maakOmgeving,
  maakToegang,
  metRegelsUit,
  NU,
  STANDAARD_TEST_INSTELLINGEN,
  UID,
} from "./omgeving";

let omgeving: RulesTestEnvironment;

beforeAll(async () => {
  omgeving = await maakOmgeving("open-elab-rules-cursisten");
});

afterAll(async () => {
  await omgeving.cleanup();
});

beforeEach(async () => {
  await omgeving.clearFirestore();
  await maakToegang(omgeving);
  await maakBeheerder(omgeving);
});

const ITEM = { titel: "Hoofdsteden", type: "quiz", toegevoegdOp: NU, laatstGeopend: NU, keren: 1 };
const MAP = { titel: "Les 1", sinds: NU };

describe("de plank van een cursist", () => {
  it("de cursist bewaart, leest, werkt bij en haalt weg", async () => {
    const cursist = db(omgeving, "cursist");
    const pad = doc(cursist, "cursisten", UID.cursist, "plank", "o1");
    await assertSucceeds(setDoc(pad, ITEM));
    await assertSucceeds(setDoc(pad, { ...ITEM, keren: 2 }));
    await assertSucceeds(getDoc(pad));
    await assertSucceeds(getDocs(collection(cursist, "cursisten", UID.cursist, "plank")));
    await assertSucceeds(deleteDoc(pad));
  });

  it("niemand anders leest of schrijft ze, ook de leraar niet", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "cursisten", UID.cursist, "plank", "o1"), ITEM));
    for (const wie of ["leraar", "beheerder", "buitenstaander", "anoniem"] as const) {
      const ander = db(omgeving, wie);
      await assertFails(getDoc(doc(ander, "cursisten", UID.cursist, "plank", "o1")));
      await assertFails(getDocs(collection(ander, "cursisten", UID.cursist, "plank")));
      await assertFails(setDoc(doc(ander, "cursisten", UID.cursist, "plank", "o2"), ITEM));
      await assertFails(deleteDoc(doc(ander, "cursisten", UID.cursist, "plank", "o1")));
    }
  });

  it("de plank is er alleen voor cursisten, en alleen onder het eigen account", async () => {
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "cursisten", UID.leraar, "plank", "o1"), ITEM));
    await assertFails(setDoc(doc(db(omgeving, "cursist"), "cursisten", UID.leraar, "plank", "o1"), ITEM));
  });

  it("wie cursist is, volgt uit Beheer > Toegang", async () => {
    const zetToegang = (toegang: Record<string, unknown>) =>
      metRegelsUit(omgeving, (d) =>
        setDoc(doc(d, "instellingen", "app"), { ...STANDAARD_TEST_INSTELLINGEN, toegang })
      );
    const plank = (wie: "cursist" | "leraar" | "beheerder" | "buitenstaander") =>
      setDoc(doc(db(omgeving, wie), "cursisten", UID[wie], "plank", "o1"), ITEM);

    // Elk Google-account mag cursist zijn; leraren en beheerders zijn het niet.
    await zetToegang({ leraarDomeinen: ["voorbeeld.school"], cursistDomeinen: ["*"], cursistPatroon: "" });
    await assertSucceeds(plank("buitenstaander"));
    await assertFails(plank("leraar"));
    await assertFails(plank("beheerder"));

    // Een eigen domein voor cursisten, zonder patroon.
    await zetToegang({ leraarDomeinen: ["school.be"], cursistDomeinen: ["voorbeeld.school"], cursistPatroon: "" });
    await assertSucceeds(plank("cursist"));
    await assertFails(plank("buitenstaander"));
    await assertFails(plank("beheerder"));

    // Geen toegang ingesteld: niemand is cursist.
    await zetToegang({ leraarDomeinen: [], cursistDomeinen: [], cursistPatroon: "" });
    await assertFails(plank("cursist"));
  });

  it("alleen de vaste velden, met een redelijke lengte", async () => {
    const pad = doc(db(omgeving, "cursist"), "cursisten", UID.cursist, "plank", "o1");
    await assertFails(setDoc(pad, { ...ITEM, naam: "Jan" }));
    await assertFails(setDoc(pad, { ...ITEM, titel: "x".repeat(201) }));
    await assertFails(setDoc(pad, { ...ITEM, keren: 0 }));
    await assertFails(setDoc(pad, { ...ITEM, keren: "veel" }));
    await assertFails(setDoc(pad, { titel: "Hoofdsteden" }));
  });
});

describe("de mappen die een cursist volgt", () => {
  it("de cursist volgt een map en stopt er weer mee", async () => {
    const cursist = db(omgeving, "cursist");
    const pad = doc(cursist, "cursisten", UID.cursist, "gevolgd", "m1");
    await assertSucceeds(setDoc(pad, MAP));
    await assertSucceeds(getDocs(collection(cursist, "cursisten", UID.cursist, "gevolgd")));
    await assertSucceeds(deleteDoc(pad));
    await assertFails(setDoc(pad, { ...MAP, leraar: "Sofie" }));
    await assertFails(setDoc(pad, { titel: "x".repeat(201), sinds: NU }));
  });

  it("de leraar van de map ziet niet wie ze volgt", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "cursisten", UID.cursist, "gevolgd", "m1"), MAP));
    await assertFails(getDoc(doc(db(omgeving, "leraar"), "cursisten", UID.cursist, "gevolgd", "m1")));
    await assertFails(getDocs(collection(db(omgeving, "beheerder"), "cursisten", UID.cursist, "gevolgd")));
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "cursisten", UID.leraar, "gevolgd", "m1"), MAP));
  });
});

describe("de eigen lijsten van een cursist", () => {
  const LIJST = {
    titel: "Woorden les 3",
    taal: "fr-FR",
    betekenisTaal: "nl-BE",
    kaarten: [
      { id: "k1", voor: "maison", achter: "het huis" },
      { id: "k2", voor: "chat", achter: "de kat" },
    ],
    gemaaktOp: NU,
    bijgewerktOp: NU,
  };
  const ID = "eigen-abc123def456";

  const zetInstellingen = (extra: Record<string, unknown>) =>
    metRegelsUit(omgeving, (d) => setDoc(doc(d, "instellingen", "app"), { ...STANDAARD_TEST_INSTELLINGEN, ...extra }));

  it("de cursist maakt een lijst, past ze aan, leest ze en wist ze", async () => {
    const cursist = db(omgeving, "cursist");
    const pad = doc(cursist, "cursisten", UID.cursist, "lijsten", ID);
    await assertSucceeds(setDoc(pad, LIJST));
    await assertSucceeds(setDoc(pad, { ...LIJST, titel: "Woorden les 4" }));
    await assertSucceeds(getDoc(pad));
    await assertSucceeds(getDocs(collection(cursist, "cursisten", UID.cursist, "lijsten")));
    await assertSucceeds(deleteDoc(pad));
  });

  it("strikt privé: niemand anders leest, schrijft of wist ze", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "cursisten", UID.cursist, "lijsten", ID), LIJST));
    for (const wie of ["leraar", "beheerder", "buitenstaander", "anoniem"] as const) {
      const ander = db(omgeving, wie);
      await assertFails(getDoc(doc(ander, "cursisten", UID.cursist, "lijsten", ID)));
      await assertFails(getDocs(collection(ander, "cursisten", UID.cursist, "lijsten")));
      await assertFails(setDoc(doc(ander, "cursisten", UID.cursist, "lijsten", ID), LIJST));
      await assertFails(deleteDoc(doc(ander, "cursisten", UID.cursist, "lijsten", ID)));
    }
    // Een leraar maakt er ook onder zijn eigen account geen.
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "cursisten", UID.leraar, "lijsten", ID), LIJST));
  });

  it("alleen een geldige lijst komt erin", async () => {
    const cursist = db(omgeving, "cursist");
    const pad = doc(cursist, "cursisten", UID.cursist, "lijsten", ID);
    await assertFails(setDoc(pad, { ...LIJST, titel: "" }));
    await assertFails(setDoc(pad, { ...LIJST, titel: "x".repeat(101) }));
    await assertFails(setDoc(pad, { ...LIJST, kaarten: [LIJST.kaarten[0]] }));
    await assertFails(setDoc(pad, { ...LIJST, kaarten: "maison;het huis" }));
    await assertFails(setDoc(pad, { ...LIJST, visibility: "organisatie" }));
    await assertFails(setDoc(pad, { titel: "Woorden", kaarten: LIJST.kaarten }));
    await assertFails(
      setDoc(pad, { ...LIJST, kaarten: Array.from({ length: 201 }, (_, i) => ({ id: `k${i}`, voor: "a", achter: "b" })) })
    );
    // Het id is dat van een eigen lijst, niet dat van een oefening van een leraar.
    await assertFails(setDoc(doc(cursist, "cursisten", UID.cursist, "lijsten", "o1"), LIJST));
  });

  it("staat Zelf maken of Mijn oefeningen uit, dan komt er niets bij, maar lezen en wissen blijft", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "cursisten", UID.cursist, "lijsten", ID), LIJST));
    const cursist = db(omgeving, "cursist");
    const pad = doc(cursist, "cursisten", UID.cursist, "lijsten", ID);
    const nieuw = doc(cursist, "cursisten", UID.cursist, "lijsten", "eigen-nieuw123456");

    await zetInstellingen({ uit: ["zelfmaken"] });
    await assertFails(setDoc(nieuw, LIJST));
    await assertFails(setDoc(pad, { ...LIJST, titel: "Anders" }));
    await assertSucceeds(getDoc(pad));

    await zetInstellingen({ uit: ["mijnoefeningen"] });
    await assertFails(setDoc(nieuw, LIJST));

    await zetInstellingen({ uit: ["escaperoom"] });
    await assertSucceeds(setDoc(nieuw, LIJST));

    await zetInstellingen({ uit: ["zelfmaken"] });
    await assertSucceeds(deleteDoc(pad));
  });

  it("open voor testers: alleen een cursist die tester is, maakt een lijst", async () => {
    await zetInstellingen({ uit: ["zelfmaken", "mijnoefeningen"], test: ["zelfmaken", "mijnoefeningen"] });
    const pad = doc(db(omgeving, "cursist"), "cursisten", UID.cursist, "lijsten", ID);
    await assertFails(setDoc(pad, LIJST));
    await metRegelsUit(omgeving, (d) =>
      setDoc(doc(d, "testers", EMAIL.cursist), { toegevoegdDoor: "x", op: NU })
    );
    await assertSucceeds(setDoc(pad, LIJST));
    // Alleen Zelf maken open voor testers, Mijn oefeningen helemaal uit: dan nog niet.
    await zetInstellingen({ uit: ["zelfmaken", "mijnoefeningen"], test: ["zelfmaken"] });
    await assertFails(setDoc(pad, { ...LIJST, titel: "Anders" }));
  });
});
