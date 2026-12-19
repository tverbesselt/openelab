/*
 * Oefeningen, mappen, codes, exit tickets, quizresultaten en gespreid herhalen.
 */
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  Bytes,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from "firebase/firestore";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import {
  assertFails,
  assertSucceeds,
  db,
  lesmap,
  maakBeheerder,
  maakOmgeving,
  maakToegang,
  metRegelsUit,
  NU,
  oefening,
  UID,
} from "./omgeving";

let omgeving: RulesTestEnvironment;

beforeAll(async () => {
  omgeving = await maakOmgeving("open-elab-rules-materiaal");
});

afterAll(async () => {
  await omgeving.cleanup();
});

beforeEach(async () => {
  await omgeving.clearFirestore();
  await maakToegang(omgeving);
});

describe("oefeningen", () => {
  it("wie de link heeft, mag één oefening ophalen, ook zonder account", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen", "o1"), oefening({ visibility: "prive" })));
    await assertSucceeds(getDoc(doc(db(omgeving, "anoniem"), "oefeningen", "o1")));
  });

  it("een lijst zonder filter is dicht: die zou privé materiaal van collega's bevatten", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen", "o1"), oefening()));
    await assertFails(getDocs(collection(db(omgeving, "collega"), "oefeningen")));
    await assertFails(getDocs(collection(db(omgeving, "anoniem"), "oefeningen")));
  });

  it("een lijst van volledige oefeningen krijgt alleen de maker, van zijn eigen materiaal", async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen", "o1"), oefening());
      await setDoc(doc(d, "oefeningen", "o2"), oefening({ visibility: "prive" }));
    });
    await assertSucceeds(
      getDocs(query(collection(db(omgeving, "leraar"), "oefeningen"), where("creatorId", "==", UID.leraar)))
    );
    // Gedeeld materiaal met vragen en antwoorden erin staat niet meer in een lijst: niet
    // voor een collega, en zeker niet voor wie niet aangemeld is.
    for (const wie of ["collega", "cursist", "anoniem"] as const) {
      const ref = collection(db(omgeving, wie), "oefeningen");
      await assertFails(getDocs(query(ref, where("visibility", "==", "organisatie"))));
    }
    await assertFails(
      getDocs(query(collection(db(omgeving, "collega"), "oefeningen"), where("creatorId", "==", UID.leraar)))
    );
  });
});

describe("overzicht", () => {
  const regel = (extra: Record<string, unknown> = {}) => {
    const { content: _inhoud, ...rest } = oefening() as Record<string, unknown>;
    void _inhoud;
    return { ...rest, aantal: 3, ...extra };
  };
  const klaar = (zichtbaar: "organisatie" | "prive" = "organisatie") =>
    metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen", "o1"), oefening({ visibility: zichtbaar }));
      await setDoc(doc(d, "overzicht", "o1"), regel({ visibility: zichtbaar }));
    });

  it("leraren lezen het overzicht van gedeeld materiaal; cursisten en anderen niet", async () => {
    await klaar();
    const gedeeld = (wie: "collega" | "cursist" | "anoniem" | "buitenstaander") =>
      getDocs(query(collection(db(omgeving, wie), "overzicht"), where("visibility", "==", "organisatie")));
    await assertSucceeds(gedeeld("collega"));
    await assertFails(gedeeld("cursist"));
    await assertFails(gedeeld("anoniem"));
    await assertFails(gedeeld("buitenstaander"));
    await assertFails(getDoc(doc(db(omgeving, "anoniem"), "overzicht", "o1")));
  });

  it("privé materiaal staat alleen in het overzicht van de maker", async () => {
    await klaar("prive");
    const eigen = (wie: "leraar" | "collega") =>
      getDocs(query(collection(db(omgeving, wie), "overzicht"), where("creatorId", "==", UID.leraar)));
    await assertSucceeds(eigen("leraar"));
    await assertFails(eigen("collega"));
    await assertFails(getDoc(doc(db(omgeving, "collega"), "overzicht", "o1")));
    // Zonder filter zou de lijst privé materiaal van collega's bevatten.
    await assertFails(getDocs(collection(db(omgeving, "leraar"), "overzicht")));
  });

  it("een regel hoort bij een oefening van dezelfde maker, zonder de inhoud", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen", "o1"), oefening()));
    const d = db(omgeving, "leraar");
    await assertSucceeds(setDoc(doc(d, "overzicht", "o1"), regel()));
    // Geen regel zonder oefening, niet voor de oefening van een ander, en nooit met inhoud.
    await assertFails(setDoc(doc(d, "overzicht", "bestaat-niet"), regel()));
    await assertFails(setDoc(doc(db(omgeving, "collega"), "overzicht", "o1"), regel({ creatorId: UID.collega })));
    await assertFails(setDoc(doc(d, "overzicht", "o1"), regel({ content: { questions: [] } })));
    await assertFails(setDoc(doc(d, "overzicht", "o1"), regel({ aantal: "veel" })));
    // De regel zegt hetzelfde als de oefening over wie ze mag zien.
    await assertFails(setDoc(doc(d, "overzicht", "o1"), regel({ visibility: "prive" })));
  });

  it("alleen de maker past zijn regel aan of haalt ze weg", async () => {
    await klaar();
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "overzicht", "o1"), { title: "Gekaapt" }));
    await assertFails(deleteDoc(doc(db(omgeving, "collega"), "overzicht", "o1")));
    await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "overzicht", "o1"), { title: "Nieuwe titel" }));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "overzicht", "o1")));
  });

  it("alleen personeel maakt materiaal, en alleen op eigen naam", async () => {
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), "oefeningen", "o1"), oefening()));
    await assertFails(setDoc(doc(db(omgeving, "cursist"), "oefeningen", "o2"), oefening({ creatorId: UID.cursist })));
    await assertFails(
      setDoc(doc(db(omgeving, "buitenstaander"), "oefeningen", "o3"), oefening({ creatorId: UID.buitenstaander }))
    );
    await assertFails(setDoc(doc(db(omgeving, "anoniem"), "oefeningen", "o4"), oefening()));
    // Een leraar die materiaal op naam van een collega zet.
    await assertFails(setDoc(doc(db(omgeving, "collega"), "oefeningen", "o5"), oefening()));
  });

  it("de vorm wordt nagekeken: titel, zichtbaarheid en code", async () => {
    const d = db(omgeving, "leraar");
    await assertFails(setDoc(doc(d, "oefeningen", "o1"), oefening({ title: "x".repeat(201) })));
    await assertFails(setDoc(doc(d, "oefeningen", "o2"), oefening({ visibility: "publiek" })));
    await assertFails(setDoc(doc(d, "oefeningen", "o3"), oefening({ shareCode: "VEELTELANGECODE" })));
  });

  it("wijzigen en wissen doet alleen de maker, en de maker blijft dezelfde", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen", "o1"), oefening()));
    await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "oefeningen", "o1"), { title: "Nieuwe titel" }));
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "oefeningen", "o1"), { title: "Gekaapt" }));
    await assertFails(updateDoc(doc(db(omgeving, "leraar"), "oefeningen", "o1"), { creatorId: UID.collega }));
    await assertFails(deleteDoc(doc(db(omgeving, "collega"), "oefeningen", "o1")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "oefeningen", "o1")));
  });
});

describe("exit tickets en quizresultaten", () => {
  const ticket = () =>
    oefening({ type: "exitticket", category: "reflectie", content: { exitTicketPrompts: ["Wat ging goed?"] } });

  beforeEach(async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen", "o1"), oefening());
      await setDoc(doc(d, "oefeningen", "t1"), ticket());
    });
  });

  it("iedereen stuurt een exit ticket in, alleen de maker leest ze", async () => {
    const inzending = { antwoorden: ["Goed", "Minder"], op: NU };
    await assertSucceeds(setDoc(doc(db(omgeving, "anoniem"), "oefeningen/t1/inzendingen", "i1"), inzending));
    await assertSucceeds(getDocs(collection(db(omgeving, "leraar"), "oefeningen/t1/inzendingen")));
    await assertFails(getDocs(collection(db(omgeving, "collega"), "oefeningen/t1/inzendingen")));
    await assertFails(getDocs(collection(db(omgeving, "anoniem"), "oefeningen/t1/inzendingen")));
  });

  it("een inzending is beperkt in vorm en kan niet meer veranderen", async () => {
    const d = db(omgeving, "anoniem");
    await assertFails(setDoc(doc(d, "oefeningen/t1/inzendingen", "i1"), { antwoorden: ["a"], op: NU, naam: "Jan" }));
    await assertFails(
      setDoc(doc(d, "oefeningen/t1/inzendingen", "i2"), { antwoorden: new Array(11).fill("a"), op: NU })
    );
    await assertSucceeds(setDoc(doc(d, "oefeningen/t1/inzendingen", "i3"), { antwoorden: ["a"], op: NU }));
    await assertFails(updateDoc(doc(d, "oefeningen/t1/inzendingen", "i3"), { antwoorden: ["b"] }));
  });

  it("alleen de maker wist wat cursisten instuurden, bijvoorbeeld voor een nieuwe groep", async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen/t1/inzendingen", "i1"), { antwoorden: ["a"], op: NU });
      await setDoc(doc(d, "oefeningen/o1/resultaten", "r1"), { foutVragen: [], aantalVragen: 3, op: NU });
    });
    await assertFails(deleteDoc(doc(db(omgeving, "anoniem"), "oefeningen/t1/inzendingen", "i1")));
    await assertFails(deleteDoc(doc(db(omgeving, "collega"), "oefeningen/o1/resultaten", "r1")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "oefeningen/t1/inzendingen", "i1")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "oefeningen/o1/resultaten", "r1")));
  });

  it("een inzending hoort bij een exit ticket dat bestaat", async () => {
    const d = db(omgeving, "anoniem");
    const inzending = { antwoorden: ["Goed"], op: NU };
    // Een verzonnen id, of een oefening van een andere werkvorm: daar komt niets terecht.
    await assertFails(setDoc(doc(d, "oefeningen/bestaat-niet/inzendingen", "i1"), inzending));
    await assertFails(setDoc(doc(d, "oefeningen/o1/inzendingen", "i1"), inzending));
    await assertSucceeds(setDoc(doc(d, "oefeningen/t1/inzendingen", "i1"), inzending));
  });

  it("elk antwoord op een exit ticket is tekst van hoogstens 1000 tekens", async () => {
    const d = db(omgeving, "anoniem");
    const stuur = (id: string, antwoorden: unknown) =>
      setDoc(doc(d, "oefeningen/t1/inzendingen", id), { antwoorden, op: NU });
    await assertSucceeds(stuur("vol", new Array(10).fill("a".repeat(1000))));
    await assertSucceeds(stuur("leeg", ["", ""]));
    await assertSucceeds(stuur("geen", []));
    await assertFails(stuur("lang", ["a".repeat(1001)]));
    await assertFails(stuur("lang-achteraan", [...new Array(9).fill("a"), "a".repeat(1001)]));
    await assertFails(stuur("getal", [5]));
    await assertFails(stuur("genest", [{ groot: "a".repeat(5000) }]));
    await assertFails(stuur("tekst", "a"));
  });

  it("de vorige versie van een oefening is er alleen voor wie ze beheert", async () => {
    const versie = { oefening: oefening(), bewaardOp: NU };
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), "oefeningen/o1/versies", "vorige"), versie));
    await assertSucceeds(getDoc(doc(db(omgeving, "leraar"), "oefeningen/o1/versies", "vorige")));
    await assertFails(getDoc(doc(db(omgeving, "collega"), "oefeningen/o1/versies", "vorige")));
    await assertFails(getDoc(doc(db(omgeving, "anoniem"), "oefeningen/o1/versies", "vorige")));
    await assertFails(setDoc(doc(db(omgeving, "collega"), "oefeningen/o1/versies", "vorige"), versie));
    // Eén vorige versie, geen archief.
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "oefeningen/o1/versies", "ouder"), versie));
  });

  it("quizresultaten zijn anoniem en geaggregeerd", async () => {
    const d = db(omgeving, "anoniem");
    await assertSucceeds(
      setDoc(doc(d, "oefeningen/o1/resultaten", "r1"), { foutVragen: ["q1"], aantalVragen: 5, op: NU })
    );
    await assertFails(
      setDoc(doc(d, "oefeningen/o1/resultaten", "r2"), { foutVragen: ["q1"], aantalVragen: 5, op: NU, wie: "Jan" })
    );
    await assertFails(setDoc(doc(d, "oefeningen/o1/resultaten", "r3"), { foutVragen: [], aantalVragen: 0, op: NU }));
    await assertSucceeds(getDocs(collection(db(omgeving, "leraar"), "oefeningen/o1/resultaten")));
    await assertFails(getDocs(collection(db(omgeving, "collega"), "oefeningen/o1/resultaten")));
  });

  it("een quizresultaat hoort bij een quiz of leestekst die bestaat, en blijft klein", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen", "l1"), oefening({ type: "lezen" })));
    const d = db(omgeving, "anoniem");
    const resultaat = (foutVragen: unknown) => ({ foutVragen, aantalVragen: 5, op: NU });
    await assertFails(setDoc(doc(d, "oefeningen/bestaat-niet/resultaten", "r1"), resultaat(["q1"])));
    await assertFails(setDoc(doc(d, "oefeningen/t1/resultaten", "r1"), resultaat(["q1"])));
    await assertSucceeds(setDoc(doc(d, "oefeningen/l1/resultaten", "r1"), resultaat(["q1"])));
    // Honderd id's van honderd tekens: dat past nog.
    await assertSucceeds(
      setDoc(doc(d, "oefeningen/o1/resultaten", "vol"), resultaat(new Array(100).fill("q".repeat(100))))
    );
    await assertFails(setDoc(doc(d, "oefeningen/o1/resultaten", "groot"), resultaat(["q".repeat(10001)])));
    // Iets anders dan tekst kan er niet groot in: een kaart of bytes weigert join().
    await assertFails(
      setDoc(doc(d, "oefeningen/o1/resultaten", "genest"), resultaat([{ groot: "q".repeat(5000) }]))
    );
    await assertFails(
      setDoc(doc(d, "oefeningen/o1/resultaten", "bytes"), resultaat([Bytes.fromUint8Array(new Uint8Array(5000))]))
    );
  });
});

describe("een beheerder en het gedeelde materiaal", () => {
  const regel = (extra: Record<string, unknown> = {}) => {
    const { content: _weg, ...rest } = oefening(extra);
    void _weg;
    return { ...rest, aantal: 0 };
  };

  beforeEach(async () => {
    await maakBeheerder(omgeving);
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen", "gedeeld"), oefening());
      await setDoc(doc(d, "overzicht", "gedeeld"), regel());
      await setDoc(doc(d, "codes", "ABC123"), { soort: "oefening", doelId: "gedeeld", creatorId: UID.leraar });
      await setDoc(doc(d, "oefeningen", "prive"), oefening({ visibility: "prive", shareCode: "PRV001" }));
      await setDoc(doc(d, "overzicht", "prive"), regel({ visibility: "prive", shareCode: "PRV001" }));
      await setDoc(doc(d, "oefeningen/gedeeld/inzendingen", "i1"), { antwoorden: ["a"], op: NU });
    });
  });

  it("past gedeeld materiaal van een collega aan, samen met de regel in het overzicht", async () => {
    const beheerder = db(omgeving, "beheerder");
    const batch = writeBatch(beheerder);
    batch.update(doc(beheerder, "oefeningen", "gedeeld"), { title: "Verbeterd", vak: "Aardrijkskunde" });
    batch.set(doc(beheerder, "overzicht", "gedeeld"), regel({ title: "Verbeterd", vak: "Aardrijkskunde" }));
    await assertSucceeds(batch.commit());
    // Een gewone collega kan dat niet.
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "oefeningen", "gedeeld"), { title: "Gekaapt" }));
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "overzicht", "gedeeld"), { title: "Gekaapt" }));
  });

  it("blijft van privé materiaal af", async () => {
    const beheerder = db(omgeving, "beheerder");
    await assertFails(updateDoc(doc(beheerder, "oefeningen", "prive"), { title: "Gekaapt" }));
    await assertFails(updateDoc(doc(beheerder, "overzicht", "prive"), { title: "Gekaapt" }));
    await assertFails(deleteDoc(doc(beheerder, "oefeningen", "prive")));
    await assertFails(getDoc(doc(beheerder, "overzicht", "prive")));
  });

  it("haalt gedeeld materiaal uit de bibliotheek of zet het in de prullenbak", async () => {
    const beheerder = db(omgeving, "beheerder");
    const weg = writeBatch(beheerder);
    weg.update(doc(beheerder, "oefeningen", "gedeeld"), { verwijderdOp: NU });
    weg.set(doc(beheerder, "overzicht", "gedeeld"), regel({ verwijderdOp: NU }));
    await assertSucceeds(weg.commit());

    const prive = writeBatch(beheerder);
    prive.update(doc(beheerder, "oefeningen", "gedeeld"), { visibility: "prive" });
    prive.set(doc(beheerder, "overzicht", "gedeeld"), regel({ visibility: "prive", verwijderdOp: NU }));
    await assertSucceeds(prive.commit());
    // Eens privé is het weer van de maker alleen.
    await assertFails(updateDoc(doc(beheerder, "oefeningen", "gedeeld"), { title: "Nog eens" }));
  });

  it("neemt gedeeld materiaal over, maar geeft het aan niemand anders", async () => {
    const beheerder = db(omgeving, "beheerder");
    await assertFails(updateDoc(doc(beheerder, "oefeningen", "gedeeld"), { creatorId: UID.collega }));

    const batch = writeBatch(beheerder);
    batch.update(doc(beheerder, "oefeningen", "gedeeld"), { creatorId: UID.beheerder, creatorName: "Een beheerder" });
    batch.set(doc(beheerder, "overzicht", "gedeeld"), regel({ creatorId: UID.beheerder, creatorName: "Een beheerder" }));
    await assertSucceeds(batch.commit());
    // De vorige maker kan er nu niet meer aan.
    await assertFails(updateDoc(doc(db(omgeving, "leraar"), "oefeningen", "gedeeld"), { visibility: "prive" }));
  });

  it("verwijdert gedeeld materiaal voorgoed, met wat cursisten instuurden en de code", async () => {
    const beheerder = db(omgeving, "beheerder");
    await assertSucceeds(getDocs(collection(beheerder, "oefeningen/gedeeld/inzendingen")));
    await assertSucceeds(deleteDoc(doc(beheerder, "oefeningen/gedeeld/inzendingen", "i1")));
    const batch = writeBatch(beheerder);
    batch.delete(doc(beheerder, "oefeningen", "gedeeld"));
    batch.delete(doc(beheerder, "overzicht", "gedeeld"));
    batch.delete(doc(beheerder, "codes", "ABC123"));
    await assertSucceeds(batch.commit());
  });
});

describe("mappen", () => {
  it("een persoonlijke map is van de leraar die ze maakte", async () => {
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), "mappen", "m1"), lesmap()));
    await assertSucceeds(getDoc(doc(db(omgeving, "anoniem"), "mappen", "m1")));
    await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "mappen", "m1"), { title: "Les 2" }));
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "mappen", "m1"), { title: "Gekaapt" }));
    await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "m1"), { shareCode: "ANDERS" }));
    await assertFails(deleteDoc(doc(db(omgeving, "collega"), "mappen", "m1")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "mappen", "m1")));
  });

  it("een organisatiemap maakt alleen een beheerder, en elke beheerder mag ze wijzigen", async () => {
    await maakBeheerder(omgeving);
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "mappen", "org1"), lesmap({ organisatie: true })));
    await assertSucceeds(
      setDoc(doc(db(omgeving, "beheerder"), "mappen", "org1"), lesmap({ organisatie: true, creatorId: UID.beheerder }))
    );
    // Een gewone leraar ziet de lijst, maar wijzigt niets.
    await assertSucceeds(
      getDocs(query(collection(db(omgeving, "leraar"), "mappen"), where("organisatie", "==", true)))
    );
    await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "org1"), { title: "Gekaapt" }));
    // Een map verandert nooit van soort.
    await assertFails(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "org1"), { organisatie: false }));
    await assertSucceeds(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "org1"), { title: "Wiskunde" }));
  });

  describe("organisatiemappen in organisatiemappen", () => {
    const orgMap = (extra: Record<string, unknown> = {}) =>
      lesmap({ organisatie: true, creatorId: UID.beheerder, ...extra });

    beforeEach(async () => {
      await maakBeheerder(omgeving);
      await metRegelsUit(omgeving, async (d) => {
        await setDoc(doc(d, "mappen", "nt2"), orgMap({ title: "Nederlands tweede taal", shareCode: "ORGNT2" }));
        await setDoc(doc(d, "mappen", "wis"), orgMap({ title: "Wiskunde", shareCode: "ORGWIS" }));
        await setDoc(doc(d, "mappen", "eigen"), lesmap({ shareCode: "EIGEN1" }));
      });
    });

    it("een beheerder zet een organisatiemap in een organisatiemap", async () => {
      await assertSucceeds(
        setDoc(doc(db(omgeving, "beheerder"), "mappen", "rg1"), orgMap({ title: "Richtgraad 1", bovenMapId: "nt2" }))
      );
      // Verplaatsen naar een andere organisatiemap, en terug naar het hoogste niveau.
      await assertSucceeds(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "rg1"), { bovenMapId: "wis" }));
      await assertSucceeds(
        updateDoc(doc(db(omgeving, "beheerder"), "mappen", "rg1"), { bovenMapId: deleteField() })
      );
      await assertSucceeds(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "wis"), { bovenMapId: "nt2" }));
    });

    it("een gewone leraar zet geen organisatiemap in een andere", async () => {
      await assertFails(
        setDoc(
          doc(db(omgeving, "leraar"), "mappen", "rg1"),
          lesmap({ organisatie: true, title: "Richtgraad 1", bovenMapId: "nt2" })
        )
      );
      await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "wis"), { bovenMapId: "nt2" }));
    });

    it("een persoonlijke map zit alleen in een eigen persoonlijke map", async () => {
      // Niet in een organisatiemap.
      await assertFails(
        setDoc(doc(db(omgeving, "leraar"), "mappen", "m2"), lesmap({ shareCode: "MAP002", bovenMapId: "nt2" }))
      );
      await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "eigen"), { bovenMapId: "nt2" }));
      // Wel in een eigen map, en er weer uit.
      await assertSucceeds(
        setDoc(doc(db(omgeving, "leraar"), "mappen", "m2"), lesmap({ shareCode: "MAP002", bovenMapId: "eigen" }))
      );
      await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "mappen", "m2"), { bovenMapId: deleteField() }));
      // Niet in de map van een collega, niet in zichzelf en niet in haar eigen submap.
      await assertFails(
        setDoc(
          doc(db(omgeving, "collega"), "mappen", "m3"),
          lesmap({ shareCode: "MAP003", creatorId: UID.collega, bovenMapId: "eigen" })
        )
      );
      await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "eigen"), { bovenMapId: "eigen" }));
      await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "mappen", "m2"), { bovenMapId: "eigen" }));
      await assertFails(updateDoc(doc(db(omgeving, "leraar"), "mappen", "eigen"), { bovenMapId: "m2" }));
      // Gewoon aanpassen blijft kunnen.
      await assertSucceeds(updateDoc(doc(db(omgeving, "leraar"), "mappen", "eigen"), { title: "Les 2" }));
    });

    it("de bovenmap is een bestaande organisatiemap", async () => {
      const beheerder = db(omgeving, "beheerder");
      // Een map die niet bestaat.
      await assertFails(setDoc(doc(beheerder, "mappen", "rg1"), orgMap({ bovenMapId: "bestaatniet" })));
      // Een persoonlijke map.
      await assertFails(setDoc(doc(beheerder, "mappen", "rg1"), orgMap({ bovenMapId: "eigen" })));
      // Geen tekst.
      await assertFails(setDoc(doc(beheerder, "mappen", "rg1"), orgMap({ bovenMapId: 42 })));
      // In zichzelf.
      await assertFails(updateDoc(doc(beheerder, "mappen", "nt2"), { bovenMapId: "nt2" }));
      // In haar eigen submap.
      await assertSucceeds(updateDoc(doc(beheerder, "mappen", "wis"), { bovenMapId: "nt2" }));
      await assertFails(updateDoc(doc(beheerder, "mappen", "nt2"), { bovenMapId: "wis" }));
    });

    it("een submap waarvan de bovenmap verdween, blijft aan te passen", async () => {
      await metRegelsUit(omgeving, (d) =>
        setDoc(doc(d, "mappen", "wees"), orgMap({ title: "Wees", shareCode: "ORGWEE", bovenMapId: "weg" }))
      );
      await assertSucceeds(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "wees"), { title: "Lezen" }));
      await assertFails(updateDoc(doc(db(omgeving, "beheerder"), "mappen", "wees"), { bovenMapId: "ookweg" }));
    });

    it("bij verwijderen schuiven de submappen in één keer een niveau hoger", async () => {
      await metRegelsUit(omgeving, async (d) => {
        await setDoc(doc(d, "mappen", "rg2"), orgMap({ title: "Richtgraad 2", shareCode: "ORGRG2", bovenMapId: "nt2" }));
        await setDoc(doc(d, "mappen", "lezen"), orgMap({ title: "Lezen", shareCode: "ORGLEZ", bovenMapId: "rg2" }));
      });
      const beheerder = db(omgeving, "beheerder");
      // Zo zoekt de app de submappen op.
      await assertSucceeds(
        getDocs(
          query(collection(beheerder, "mappen"), where("organisatie", "==", true), where("bovenMapId", "==", "rg2"))
        )
      );
      const batch = writeBatch(beheerder);
      batch.delete(doc(beheerder, "mappen", "rg2"));
      batch.update(doc(beheerder, "mappen", "lezen"), { bovenMapId: "nt2" });
      await assertSucceeds(batch.commit());
    });
  });

  it("cursisten en buitenstaanders vragen geen lijsten op", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "mappen", "org1"), lesmap({ organisatie: true })));
    const q = (wie: "cursist" | "anoniem" | "buitenstaander") =>
      getDocs(query(collection(db(omgeving, wie), "mappen"), where("organisatie", "==", true)));
    await assertFails(q("cursist"));
    await assertFails(q("anoniem"));
    await assertFails(q("buitenstaander"));
  });
});

describe("codes", () => {
  it("een code leidt iedereen naar een oefening, maar alleen personeel maakt ze", async () => {
    const code = { soort: "oefening", doelId: "o1", creatorId: UID.leraar };
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), "codes", "ABC123"), code));
    await assertSucceeds(getDoc(doc(db(omgeving, "anoniem"), "codes", "ABC123")));
    await assertFails(getDocs(collection(db(omgeving, "anoniem"), "codes")));
    await assertFails(setDoc(doc(db(omgeving, "cursist"), "codes", "DEF456"), { ...code, creatorId: UID.cursist }));
    // Een bestaande code neem je niet over.
    await assertFails(setDoc(doc(db(omgeving, "collega"), "codes", "ABC123"), { ...code, creatorId: UID.collega }));
    await assertFails(updateDoc(doc(db(omgeving, "leraar"), "codes", "ABC123"), { doelId: "o2" }));
  });

  it("de code van een organisatiemap vraagt een beheerder", async () => {
    await maakBeheerder(omgeving);
    const code = { soort: "map", doelId: "org1", organisatie: true };
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "codes", "ORG001"), { ...code, creatorId: UID.leraar }));
    await assertSucceeds(
      setDoc(doc(db(omgeving, "beheerder"), "codes", "ORG001"), { ...code, creatorId: UID.beheerder })
    );
    // Een andere beheerder ruimt ze op; een gewone leraar niet.
    await assertFails(deleteDoc(doc(db(omgeving, "leraar"), "codes", "ORG001")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "beheerder"), "codes", "ORG001")));
  });
});

describe("gespreid herhalen", () => {
  const item = { id: "o1_k1", oefeningId: "o1", kaartId: "k1", doos: 2, volgende: "2026-10-12", bijgewerkt: NU };

  it("blijft van de cursist zelf; ook de leraar leest het niet", async () => {
    await assertSucceeds(setDoc(doc(db(omgeving, "cursist"), `herhalingen/${UID.cursist}/items`, "o1_k1"), item));
    await assertSucceeds(getDocs(collection(db(omgeving, "cursist"), `herhalingen/${UID.cursist}/items`)));
    await assertFails(getDocs(collection(db(omgeving, "leraar"), `herhalingen/${UID.cursist}/items`)));
    await assertFails(setDoc(doc(db(omgeving, "leraar"), `herhalingen/${UID.cursist}/items`, "o1_k2"), item));
    await assertFails(setDoc(doc(db(omgeving, "anoniem"), "herhalingen/iemand/items", "o1_k1"), item));
  });

  it("de Leitner-doos blijft tussen 0 en 5", async () => {
    const d = db(omgeving, "cursist");
    await assertFails(setDoc(doc(d, `herhalingen/${UID.cursist}/items`, "x"), { ...item, doos: 6 }));
    await assertFails(setDoc(doc(d, `herhalingen/${UID.cursist}/items`, "y"), { ...item, extra: true }));
  });

  it("alleen wie hier een rol heeft, bewaart herhalingen; lezen en wissen blijft kunnen", async () => {
    const pad = `herhalingen/${UID.buitenstaander}/items`;
    const buiten = db(omgeving, "buitenstaander");
    await assertFails(setDoc(doc(buiten, pad, "o1_k1"), item));
    await assertSucceeds(getDocs(collection(buiten, pad)));
    await assertSucceeds(deleteDoc(doc(buiten, pad, "o1_k1")));
    // Een leraar oefent ook, met zijn eigen herhalingen.
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), `herhalingen/${UID.leraar}/items`, "o1_k1"), item));
  });

  it("het id in een herhaling blijft kort", async () => {
    const d = db(omgeving, "cursist");
    const pad = `herhalingen/${UID.cursist}/items`;
    await assertSucceeds(setDoc(doc(d, pad, "kort"), { ...item, id: "a".repeat(220) }));
    await assertFails(setDoc(doc(d, pad, "lang"), { ...item, id: "a".repeat(221) }));
    await assertFails(setDoc(doc(d, pad, "getal"), { ...item, id: 5 }));
  });

  it("vierhonderd herhalingen in één keer bewaren blijft kunnen", async () => {
    const d = db(omgeving, "cursist");
    const samen = writeBatch(d);
    for (let i = 0; i < 400; i++) {
      samen.set(doc(d, `herhalingen/${UID.cursist}/items`, `o1_k${i}`), { ...item, id: `o1_k${i}`, kaartId: `k${i}` });
    }
    await assertSucceeds(samen.commit());
  });
});

describe("de voortgang in een Woordrace", () => {
  const stand = { oefeningId: "race-1", piloot: "vos", stand: { "rw-1": 3, "rw-2": 5 }, bijgewerkt: NU };
  const pad = `racevoortgang/${UID.cursist}/items`;

  it("blijft van de cursist zelf; ook de leraar leest ze niet", async () => {
    const eigen = db(omgeving, "cursist");
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), stand));
    await assertSucceeds(getDoc(doc(eigen, pad, "race-1")));
    // Nog niet gereden: lezen mag, er staat gewoon niets.
    await assertSucceeds(getDoc(doc(eigen, pad, "race-2")));
    await assertFails(getDoc(doc(db(omgeving, "leraar"), pad, "race-1")));
    await assertFails(setDoc(doc(db(omgeving, "leraar"), pad, "race-1"), stand));
    await assertFails(setDoc(doc(db(omgeving, "anoniem"), "racevoortgang/iemand/items", "race-1"), stand));
  });

  it("mag zonder piloot, maar niet met iets anders erbij of onder een ander id", async () => {
    const eigen = db(omgeving, "cursist");
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- de piloot is nog niet gekozen
    const { piloot, ...zonderPiloot } = stand;
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), zonderPiloot));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), { ...stand, punten: 10 }));
    await assertFails(setDoc(doc(eigen, pad, "race-9"), stand));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), { ...stand, stand: "alles" }));
  });

  it("houdt de stand op hoogstens 300 woorden", async () => {
    const eigen = db(omgeving, "cursist");
    const woorden = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`rw-${i}`, 1]));
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), { ...stand, stand: woorden(300) }));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), { ...stand, stand: woorden(301) }));
  });

  it("in de stand staan alleen treden: kleine gehele getallen onder korte id's", async () => {
    const eigen = db(omgeving, "cursist");
    const met = (waarden: Record<string, unknown>) => ({ ...stand, stand: waarden });
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": 0, "rw-2": 3 })));
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), met({})));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": "a".repeat(5000) })));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": { diep: "a".repeat(5000) } })));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": 10 })));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": -1 })));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met({ "rw-1": 1.5 })));
    // Driehonderd id's van honderd tekens passen; veel langere niet.
    const lang = (tekens: number) =>
      Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`${i}`.padStart(tekens, "w"), 1]));
    await assertSucceeds(setDoc(doc(eigen, pad, "race-1"), met(lang(100))));
    await assertFails(setDoc(doc(eigen, pad, "race-1"), met(lang(101))));
  });

  it("alleen wie hier een rol heeft, bewaart een stand", async () => {
    const buiten = db(omgeving, "buitenstaander");
    const eigenPad = `racevoortgang/${UID.buitenstaander}/items`;
    await assertFails(setDoc(doc(buiten, eigenPad, "race-1"), stand));
    await assertSucceeds(getDoc(doc(buiten, eigenPad, "race-1")));
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), `racevoortgang/${UID.leraar}/items`, "race-1"), stand));
  });
});

describe("al de rest", () => {
  it("een onbekende collectie is dicht, ook voor een beheerder", async () => {
    await maakBeheerder(omgeving);
    await assertFails(setDoc(doc(db(omgeving, "beheerder"), "logboek", "x"), { a: 1 }));
    await assertFails(getDoc(doc(db(omgeving, "leraar"), "gebruikers", "x")));
  });
});

describe("schrijfopdracht", () => {
  const werk = (extra: Record<string, unknown> = {}) => ({
    naam: "Amira",
    tekst: "Mijn tekst",
    log: "[]",
    begonnenOp: NU,
    bewaardOp: NU,
    ingediend: false,
    afgekapt: false,
    vervalt: Timestamp.fromMillis(Date.now() + 180 * DAG),
    ...extra,
  });
  const DAG = 24 * 60 * 60 * 1000;

  beforeEach(async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "oefeningen", "s1"), oefening({ type: "schrijven", content: {} }));
      await setDoc(doc(d, "oefeningen", "q1"), oefening());
    });
  });

  it("een cursist bewaart en werkt bij, maar leest niets terug", async () => {
    const d = db(omgeving, "anoniem");
    await assertSucceeds(setDoc(doc(d, "oefeningen/s1/schrijfwerk", "toestel-1"), werk()));
    await assertSucceeds(
      setDoc(doc(d, "oefeningen/s1/schrijfwerk", "toestel-1"), werk({ tekst: "Mijn tekst, verder", ingediend: true }))
    );
    await assertFails(getDoc(doc(d, "oefeningen/s1/schrijfwerk", "toestel-1")));
    await assertFails(getDocs(collection(d, "oefeningen/s1/schrijfwerk")));
    await assertFails(deleteDoc(doc(d, "oefeningen/s1/schrijfwerk", "toestel-1")));
  });

  it("alleen wie de oefening beheert leest en wist het werk", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "oefeningen/s1/schrijfwerk", "toestel-1"), werk()));
    await assertFails(getDocs(collection(db(omgeving, "collega"), "oefeningen/s1/schrijfwerk")));
    await assertFails(deleteDoc(doc(db(omgeving, "collega"), "oefeningen/s1/schrijfwerk", "toestel-1")));
    await assertSucceeds(getDocs(collection(db(omgeving, "leraar"), "oefeningen/s1/schrijfwerk")));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), "oefeningen/s1/schrijfwerk", "toestel-1")));
  });

  it("weigert werk met een verkeerde vorm, of bij een andere werkvorm", async () => {
    const d = db(omgeving, "anoniem");
    const pad = "oefeningen/s1/schrijfwerk";
    await assertFails(setDoc(doc(d, pad, "a"), werk({ punten: 10 })));
    await assertFails(setDoc(doc(d, pad, "b"), werk({ naam: "" })));
    await assertFails(setDoc(doc(d, pad, "c"), werk({ naam: "x".repeat(41) })));
    await assertFails(setDoc(doc(d, pad, "d"), werk({ tekst: "x".repeat(50001) })));
    await assertFails(setDoc(doc(d, pad, "e"), werk({ ingediend: "ja" })));
    const { afgekapt: _weg, ...zonder } = werk();
    void _weg;
    await assertFails(setDoc(doc(d, pad, "f"), zonder));
    await assertFails(setDoc(doc(d, pad, "x".repeat(65)), werk()));
    await assertFails(setDoc(doc(d, "oefeningen/q1/schrijfwerk", "g"), werk()));
    await assertFails(setDoc(doc(d, "oefeningen/bestaat-niet/schrijfwerk", "h"), werk()));
  });

  it("aanvaardt het gesprek met de assistent, binnen de grens", async () => {
    const d = db(omgeving, "anoniem");
    const pad = "oefeningen/s1/schrijfwerk";
    const gesprek = JSON.stringify([[1000, "c", "Is dit goed?"], [3000, "a", "Ja."]]);
    await assertSucceeds(setDoc(doc(d, pad, "toestel-1"), werk({ gesprek })));
    await assertFails(setDoc(doc(d, pad, "toestel-2"), werk({ gesprek: "x".repeat(150001) })));
    await assertFails(setDoc(doc(d, pad, "toestel-3"), werk({ gesprek: [] })));
  });

  it("eist een vervaldatum, hoogstens een goed half jaar ver", async () => {
    const d = db(omgeving, "anoniem");
    const pad = "oefeningen/s1/schrijfwerk";
    const { vervalt: _weg, ...zonder } = werk();
    void _weg;
    await assertFails(setDoc(doc(d, pad, "a"), zonder));
    await assertFails(setDoc(doc(d, pad, "b"), werk({ vervalt: Timestamp.fromMillis(Date.now() + 200 * DAG) })));
    await assertFails(setDoc(doc(d, pad, "c"), werk({ vervalt: Timestamp.fromMillis(Date.now() - DAG) })));
    await assertFails(setDoc(doc(d, pad, "d"), werk({ vervalt: "2027-06-01" })));
    await assertSucceeds(setDoc(doc(d, pad, "e"), werk({ vervalt: Timestamp.fromMillis(Date.now() + 30 * DAG) })));
  });

  it("de teller van de assistent schrijft alleen de server", async () => {
    const pad = "oefeningen/s1/schrijfhulp";
    await assertFails(setDoc(doc(db(omgeving, "anoniem"), pad, "toestel-1"), { aantal: 0 }));
    await assertFails(setDoc(doc(db(omgeving, "leraar"), pad, "toestel-1"), { aantal: 0 }));
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, pad, "toestel-1"), { aantal: 30 }));
    await assertFails(setDoc(doc(db(omgeving, "anoniem"), pad, "toestel-1"), { aantal: 0 }));
    await assertFails(deleteDoc(doc(db(omgeving, "anoniem"), pad, "toestel-1")));
    await assertFails(getDoc(doc(db(omgeving, "anoniem"), pad, "toestel-1")));
    await assertFails(getDocs(collection(db(omgeving, "collega"), pad)));
    await assertSucceeds(getDocs(collection(db(omgeving, "leraar"), pad)));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "leraar"), pad, "toestel-1")));
  });
});
