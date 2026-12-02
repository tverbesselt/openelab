/*
 * Vakgroepen, materiaal dat met een vakgroep gedeeld is, en wat een leraar voor zichzelf
 * bewaart (klaslijst en digibord).
 */
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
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
  oefening,
  UID,
} from "./omgeving";

let omgeving: RulesTestEnvironment;

beforeAll(async () => {
  omgeving = await maakOmgeving("open-elab-rules-delen");
});

afterAll(async () => {
  await omgeving.cleanup();
});

beforeEach(async () => {
  await omgeving.clearFirestore();
  await maakToegang(omgeving);
});

/** Een vakgroep van de leraar; standaard zit alleen hij erin. */
const groep = (extra: Record<string, unknown> = {}) => ({
  naam: "Frans",
  leden: [EMAIL.leraar],
  creatorId: UID.leraar,
  creatorName: "Sofie Peeters",
  createdAt: NU,
  ...extra,
});

const metCollega = () =>
  metRegelsUit(omgeving, (d) => setDoc(doc(d, "vakgroepen", "g1"), groep({ leden: [EMAIL.leraar, EMAIL.collega] })));

describe("vakgroepen", () => {
  it("een leraar maakt een vakgroep waar hij zelf in zit", async () => {
    await assertSucceeds(setDoc(doc(db(omgeving, "leraar"), "vakgroepen", "g1"), groep()));
    // Niet zonder jezelf, niet op naam van een ander, niet als cursist.
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "vakgroepen", "g2"), groep({ leden: [EMAIL.collega] })));
    await assertFails(setDoc(doc(db(omgeving, "collega"), "vakgroepen", "g3"), groep({ leden: [EMAIL.collega] })));
    await assertFails(
      setDoc(
        doc(db(omgeving, "cursist"), "vakgroepen", "g4"),
        groep({ creatorId: UID.cursist, leden: [EMAIL.cursist.toLowerCase()] })
      )
    );
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "vakgroepen", "g5"), groep({ naam: "" })));
    await assertFails(setDoc(doc(db(omgeving, "leraar"), "vakgroepen", "g6"), groep({ geheim: true })));
  });

  it("alleen de leden zien de groep, en elk vraagt alleen zijn eigen groepen op", async () => {
    await metCollega();
    const eigen = (wie: "leraar" | "collega" | "beheerder", adres: string) =>
      getDocs(query(collection(db(omgeving, wie), "vakgroepen"), where("leden", "array-contains", adres)));
    await assertSucceeds(eigen("leraar", EMAIL.leraar));
    await assertSucceeds(eigen("collega", EMAIL.collega));
    await assertSucceeds(getDoc(doc(db(omgeving, "collega"), "vakgroepen", "g1")));
    // Wie er niet in zit, ziet niets: ook niet door naar het adres van een collega te vragen.
    await assertFails(eigen("beheerder", EMAIL.leraar));
    await assertFails(getDoc(doc(db(omgeving, "beheerder"), "vakgroepen", "g1")));
    await assertFails(getDoc(doc(db(omgeving, "cursist"), "vakgroepen", "g1")));
    await assertFails(getDocs(collection(db(omgeving, "leraar"), "vakgroepen")));
  });

  it("de maker beheert de leden; een lid kan er alleen zelf uit stappen", async () => {
    await metCollega();
    const ref = (wie: "leraar" | "collega") => doc(db(omgeving, wie), "vakgroepen", "g1");
    await assertSucceeds(updateDoc(ref("leraar"), { naam: "Frans 1" }));
    await assertSucceeds(updateDoc(ref("leraar"), { leden: arrayUnion(EMAIL.beheerder) }));
    // Een lid past niets aan en haalt niemand anders weg.
    await assertFails(updateDoc(ref("collega"), { naam: "Gekaapt" }));
    await assertFails(updateDoc(ref("collega"), { leden: arrayUnion("iemand@voorbeeld.school") }));
    await assertFails(updateDoc(ref("collega"), { leden: arrayRemove(EMAIL.leraar) }));
    await assertFails(deleteDoc(ref("collega")));
    // Zelf eruit stappen kan.
    await assertSucceeds(updateDoc(ref("collega"), { leden: arrayRemove(EMAIL.collega) }));
    await assertFails(getDoc(ref("collega")));
    // De maker blijft erin, en kan de groep verwijderen.
    await assertFails(updateDoc(ref("leraar"), { leden: arrayRemove(EMAIL.leraar) }));
    await assertFails(updateDoc(ref("leraar"), { creatorId: UID.collega }));
    await assertSucceeds(deleteDoc(ref("leraar")));
  });

  it("een beheerder ruimt een vakgroep op, bijvoorbeeld als de maker vertrok", async () => {
    await metCollega();
    await maakBeheerder(omgeving);
    await assertSucceeds(getDoc(doc(db(omgeving, "beheerder"), "vakgroepen", "g1")));
    await assertSucceeds(updateDoc(doc(db(omgeving, "beheerder"), "vakgroepen", "g1"), { leden: [EMAIL.collega] }));
    await assertSucceeds(deleteDoc(doc(db(omgeving, "beheerder"), "vakgroepen", "g1")));
  });
});

describe("materiaal delen met een vakgroep", () => {
  const gedeeld = (extra: Record<string, unknown> = {}) => oefening({ visibility: "groep", groepId: "g1", ...extra });
  const regel = (extra: Record<string, unknown> = {}) => {
    const { content: _inhoud, ...rest } = gedeeld() as Record<string, unknown>;
    void _inhoud;
    return { ...rest, aantal: 3, ...extra };
  };
  const deel = async () => {
    const d = db(omgeving, "leraar");
    const batch = writeBatch(d);
    batch.set(doc(d, "oefeningen", "o1"), gedeeld());
    batch.set(doc(d, "overzicht", "o1"), regel());
    await batch.commit();
  };
  const vanGroep = (wie: "leraar" | "collega" | "beheerder" | "cursist", groepId = "g1") =>
    getDocs(
      query(
        collection(db(omgeving, wie), "overzicht"),
        where("visibility", "==", "groep"),
        where("groepId", "==", groepId)
      )
    );

  it("de leden vinden het in hun overzicht; wie niet in de groep zit, ook een beheerder, niet", async () => {
    await metCollega();
    await maakBeheerder(omgeving);
    await assertSucceeds(deel());
    await assertSucceeds(vanGroep("collega"));
    await assertSucceeds(getDoc(doc(db(omgeving, "collega"), "overzicht", "o1")));
    await assertFails(vanGroep("beheerder"));
    await assertFails(getDoc(doc(db(omgeving, "beheerder"), "overzicht", "o1")));
    await assertFails(vanGroep("cursist"));
    // Zonder de groep erbij zou de lijst materiaal van andere groepen bevatten.
    await assertFails(
      getDocs(query(collection(db(omgeving, "collega"), "overzicht"), where("visibility", "==", "groep")))
    );
    // Een lid bekijkt en kopieert, maar past het origineel niet aan.
    await assertFails(updateDoc(doc(db(omgeving, "collega"), "oefeningen", "o1"), { title: "Gekaapt" }));
    await assertFails(updateDoc(doc(db(omgeving, "beheerder"), "oefeningen", "o1"), { title: "Gekaapt" }));
  });

  it("delen kan alleen met een groep waar je zelf in zit, en altijd met een groep erbij", async () => {
    await metRegelsUit(omgeving, (d) => setDoc(doc(d, "vakgroepen", "g1"), groep()));
    const collega = db(omgeving, "collega");
    await assertFails(setDoc(doc(collega, "oefeningen", "o2"), gedeeld({ creatorId: UID.collega })));
    const leraar = db(omgeving, "leraar");
    await assertFails(setDoc(doc(leraar, "oefeningen", "o3"), oefening({ visibility: "groep" })));
    await assertFails(setDoc(doc(leraar, "oefeningen", "o4"), gedeeld({ groepId: "bestaat-niet" })));
    await assertSucceeds(setDoc(doc(leraar, "oefeningen", "o5"), gedeeld()));
    // Van privé naar de groep, en weer terug.
    await assertSucceeds(setDoc(doc(leraar, "oefeningen", "o6"), oefening({ visibility: "prive" })));
    await assertSucceeds(updateDoc(doc(leraar, "oefeningen", "o6"), { visibility: "groep", groepId: "g1" }));
    await assertSucceeds(updateDoc(doc(leraar, "oefeningen", "o6"), { visibility: "organisatie" }));
  });

  it("de regel in het overzicht noemt dezelfde groep als de oefening", async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "vakgroepen", "g1"), groep());
      await setDoc(doc(d, "oefeningen", "o1"), gedeeld());
    });
    const d = db(omgeving, "leraar");
    await assertFails(setDoc(doc(d, "overzicht", "o1"), regel({ groepId: "g2" })));
    await assertFails(setDoc(doc(d, "overzicht", "o1"), regel({ visibility: "organisatie" })));
    await assertSucceeds(setDoc(doc(d, "overzicht", "o1"), regel()));
  });

  it("wie uit de groep stapte, past zijn gedeelde materiaal nog aan maar deelt niets nieuws", async () => {
    await metRegelsUit(omgeving, async (d) => {
      await setDoc(doc(d, "vakgroepen", "g1"), groep({ leden: [EMAIL.leraar] }));
      await setDoc(doc(d, "oefeningen", "o1"), gedeeld({ creatorId: UID.collega }));
    });
    const collega = db(omgeving, "collega");
    await assertSucceeds(updateDoc(doc(collega, "oefeningen", "o1"), { title: "Verbeterd" }));
    await assertSucceeds(updateDoc(doc(collega, "oefeningen", "o1"), { visibility: "prive" }));
    await assertFails(updateDoc(doc(collega, "oefeningen", "o1"), { visibility: "groep" }));
  });
});

describe("wat een leraar voor zichzelf bewaart", () => {
  const klaslijst = { tekst: "An, Jan, Fatma", afwezig: ["Jan"], bijgewerkt: NU };
  const digibord = { doelen: ["Je kan een afspraak maken"], opdracht: "Werk in duo's", oefeningId: "", bijgewerkt: NU };
  const pad = (uid: string) => `leraren/${uid}/bewaard`;

  it("de klaslijst en het digibord leest en schrijft alleen de leraar zelf", async () => {
    await maakBeheerder(omgeving);
    const leraar = db(omgeving, "leraar");
    await assertSucceeds(setDoc(doc(leraar, pad(UID.leraar), "klaslijst"), klaslijst));
    await assertSucceeds(setDoc(doc(leraar, pad(UID.leraar), "digibord"), digibord));
    await assertSucceeds(getDoc(doc(leraar, pad(UID.leraar), "klaslijst")));
    // Namen van cursisten: ook een collega of een beheerder leest ze niet.
    await assertFails(getDoc(doc(db(omgeving, "collega"), pad(UID.leraar), "klaslijst")));
    await assertFails(getDoc(doc(db(omgeving, "beheerder"), pad(UID.leraar), "klaslijst")));
    await assertFails(setDoc(doc(db(omgeving, "collega"), pad(UID.leraar), "klaslijst"), klaslijst));
    await assertFails(getDoc(doc(db(omgeving, "anoniem"), pad(UID.leraar), "klaslijst")));
    await assertSucceeds(deleteDoc(doc(leraar, pad(UID.leraar), "klaslijst")));
  });

  it("alleen de bekende vormen, beperkt in grootte, en niet voor cursisten", async () => {
    const leraar = db(omgeving, "leraar");
    await assertFails(setDoc(doc(leraar, pad(UID.leraar), "iets-anders"), klaslijst));
    await assertFails(setDoc(doc(leraar, pad(UID.leraar), "klaslijst"), { ...klaslijst, tekst: "x".repeat(5001) }));
    await assertFails(setDoc(doc(leraar, pad(UID.leraar), "klaslijst"), { ...klaslijst, extra: true }));
    await assertFails(setDoc(doc(leraar, pad(UID.leraar), "klaslijst"), digibord));
    await assertFails(
      setDoc(doc(leraar, pad(UID.leraar), "digibord"), { ...digibord, doelen: ["1", "2", "3", "4", "5", "6"] })
    );
    await assertFails(setDoc(doc(db(omgeving, "cursist"), pad(UID.cursist), "klaslijst"), klaslijst));
  });
});
