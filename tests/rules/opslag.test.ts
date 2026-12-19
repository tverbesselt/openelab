/*
 * De opslag van de app zelf, bovenop de Firestore-databank, tegen de emulator en door de
 * echte regels. De andere regeltests schrijven rechtstreeks naar Firestore; deze test
 * roept de methodes aan die de pagina's gebruiken, als de persoon die dat in de app doet.
 * Zo blijkt dat wat de opslag wegschrijft ook is wat de regels toelaten.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { kortVan } from "@/lib/oefeningKort";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, Timestamp } from "firebase/firestore";
import { maakOpslag } from "../../src/lib/opslag/opslag";
import { maakFirestoreDatabank } from "../../src/lib/opslag/firestore";
import type { Opslag } from "../../src/lib/opslag/types";
import type {
  BordItem,
  EigenKlaslijst,
  Exercise,
  Herhaling,
  Lesmap,
  LiveSessie,
  Tekening,
  Vakgroep,
  WedstrijdSpeler,
} from "../../src/lib/types";
import {
  db,
  EMAIL,
  lesmap,
  maakBeheerder,
  maakOmgeving,
  maakToegang,
  metRegelsUit,
  NU,
  oefening,
  PNG_DATA_URL,
  sessie,
  STANDAARD_BORD,
  UID,
  WEDSTRIJD_VRAAG,
  WEDSTRIJD_WACHT,
  type Persoon,
} from "./omgeving";

let omgeving: RulesTestEnvironment;

beforeAll(async () => {
  omgeving = await maakOmgeving("open-elab-rules-opslag");
});

afterAll(async () => {
  await omgeving.cleanup();
});

beforeEach(async () => {
  await omgeving.clearFirestore();
  await maakToegang(omgeving);
});

/** De opslag zoals de app ze gebruikt, aangemeld als deze persoon. */
function als(wie: Persoon): Opslag {
  // Eén verbinding per persoon: een batch en haar documenten moeten uit dezelfde komen.
  const verbinding = db(omgeving, wie);
  return maakOpslag(maakFirestoreDatabank(() => verbinding), kortVan);
}

const LERAAR = { id: UID.leraar, naam: "Alex De Vries" };
const BEHEERDER = { id: UID.beheerder, naam: "Beheerder" };
const CODE = "123456";

const eenOefening = (id: string, extra: Record<string, unknown> = {}) =>
  ({ ...oefening({ shareCode: `OEF${id.toUpperCase()}`, ...extra }), id }) as unknown as Exercise;
/** Een exit ticket: alleen daar kan een cursist antwoorden insturen. */
const eenTicket = (id: string, extra: Record<string, unknown> = {}) =>
  eenOefening(id, { type: "exitticket", content: { exitTicketPrompts: ["Wat ging goed?"] }, ...extra });
const eenMap = (id: string, extra: Record<string, unknown> = {}) =>
  ({ ...lesmap({ shareCode: `MAP${id.toUpperCase()}`, ...extra }), id }) as unknown as Lesmap;
const eenSessie = (extra: Record<string, unknown> = {}) => sessie(extra) as unknown as LiveSessie;

/** Wacht tot een luisteraar de verwachte stand meldt. */
async function tot<T>(lees: () => T, klopt: (waarde: T) => boolean): Promise<T> {
  for (let poging = 0; poging < 100; poging++) {
    if (klopt(lees())) return lees();
    await new Promise((klaar) => setTimeout(klaar, 50));
  }
  throw new Error(`Niet bereikt; laatste stand: ${JSON.stringify(lees())}`);
}

describe("materiaal", () => {
  it("een leraar maakt, wijzigt en verwijdert; een cursist opent via de code", async () => {
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenOefening("a"), eenOefening("b", { visibility: "prive" })]);

    const cursist = als("anoniem");
    expect(await cursist.viaCode("oefa")).toEqual({ soort: "oefening", id: "a" });
    expect((await cursist.oefening("a"))?.title).toBe("Hoofdsteden");
    expect(await cursist.viaCode("BESTAATNIET")).toBeNull();

    expect((await leraar.zichtbareOefeningen(LERAAR)).map((ex) => ex.id).sort()).toEqual(["a", "b"]);
    expect((await als("collega").zichtbareOefeningen({ id: UID.collega, naam: "Jan" })).map((ex) => ex.id)).toEqual(["a"]);

    await leraar.wijzigOefening("a", { title: "Hoofdsteden van Europa" });
    expect((await leraar.oefening("a"))?.title).toBe("Hoofdsteden van Europa");

    // Het overzicht volgt mee, zonder de inhoud; een cursist of wie niet aangemeld is, krijgt het niet.
    const collega = als("collega");
    const [regel] = await collega.zichtbareOefeningen({ id: UID.collega, naam: "Jan" });
    expect(regel.title).toBe("Hoofdsteden van Europa");
    expect("content" in regel).toBe(false);
    await expect(als("cursist").zichtbareOefeningen({ id: UID.cursist, naam: "Cursist" })).rejects.toThrow();
    expect(await cursist.zichtbareOefeningen(null)).toEqual([]);

    // Privé zetten haalt de oefening uit het overzicht van de collega.
    await leraar.wijzigOefening("a", { visibility: "prive" });
    expect(await collega.zichtbareOefeningen({ id: UID.collega, naam: "Jan" })).toEqual([]);
    expect((await leraar.eigenOefeningen(LERAAR)).map((ex) => ex.id).sort()).toEqual(["a", "b"]);

    // Naar de prullenbak: uit de lijsten, terug te zetten, en daarna voorgoed weg.
    await leraar.verwijderOefening("a");
    expect((await leraar.zichtbareOefeningen(LERAAR)).map((ex) => ex.id)).toEqual(["b"]);
    expect((await leraar.prullenbak(LERAAR, false)).map((ex) => ex.id)).toEqual(["a"]);
    await leraar.herstelOefening("a");
    expect((await leraar.zichtbareOefeningen(LERAAR)).map((ex) => ex.id).sort()).toEqual(["a", "b"]);

    await cursist.stuurQuizresultaat("a", ["q1"], 5);
    await leraar.wisOefening("a");
    expect(await cursist.viaCode("OEFA")).toBeNull();
    expect(await cursist.oefening("a")).toBeNull();
    expect((await leraar.zichtbareOefeningen(LERAAR)).map((ex) => ex.id)).toEqual(["b"]);
  });

  it("een beheerder verbetert, neemt over en verwijdert gedeeld materiaal van een collega", async () => {
    await maakBeheerder(omgeving);
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenTicket("a"), eenOefening("p", { visibility: "prive" })]);
    await als("anoniem").stuurInzending("a", ["Goed"]);
    const beheerder = als("beheerder");

    // Aanpassen met het formulier: de vorige versie blijft bewaard.
    const oud = (await beheerder.oefening("a"))!;
    await beheerder.vervangOefening({ ...oud, title: "Verbeterd", vak: "Aardrijkskunde" } as Exercise);
    expect((await leraar.oefening("a"))?.title).toBe("Verbeterd");
    expect((await leraar.vorigeVersie("a"))?.oefening.title).toBe("Hoofdsteden");
    await beheerder.herstelVorigeVersie("a");
    expect((await leraar.oefening("a"))?.title).toBe("Hoofdsteden");

    // Privé materiaal blijft van de maker.
    await expect(beheerder.wijzigOefening("p", { title: "Gekaapt" })).rejects.toThrow();
    await expect(beheerder.verwijderOefening("p")).rejects.toThrow();

    // Overnemen: de beheerder wordt de maker en ziet wat er instuurde.
    await beheerder.wijzigOefening("a", { creatorId: BEHEERDER.id, creatorName: BEHEERDER.naam });
    expect(await beheerder.inzendingen("a")).toHaveLength(1);
    await expect(leraar.inzendingen("a")).rejects.toThrow();

    await beheerder.verwijderOefening("a");
    expect((await beheerder.prullenbak(BEHEERDER, true)).map((ex) => ex.id)).toEqual(["a"]);
    await beheerder.wisOefening("a");
    expect(await als("anoniem").viaCode("OEFA")).toBeNull();
  });

  it("een beheerder haalt gedeeld materiaal van een collega weg zonder het over te nemen", async () => {
    await maakBeheerder(omgeving);
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenOefening("a")]);
    await als("anoniem").stuurQuizresultaat("a", ["q1"], 2);
    const beheerder = als("beheerder");

    await beheerder.verwijderOefening("a");
    // De maker vindt het terug in zijn eigen prullenbak; een collega niet.
    expect((await leraar.prullenbak(LERAAR, false)).map((ex) => ex.id)).toEqual(["a"]);
    expect(await als("collega").prullenbak({ id: UID.collega, naam: "Jan" }, false)).toEqual([]);
    await beheerder.wisOefening("a");
    expect(await leraar.oefening("a")).toBeNull();
    expect(await als("anoniem").viaCode("OEFA")).toBeNull();
  });

  it("de maker wist wat cursisten instuurden", async () => {
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenOefening("a"), eenTicket("t")]);
    const cursist = als("anoniem");
    await cursist.stuurInzending("t", ["Goed"]);
    await cursist.stuurQuizresultaat("a", ["q1"], 5);

    await expect(als("collega").wisInzendingen("t")).rejects.toThrow();
    await leraar.wisInzendingen("t");
    await leraar.wisQuizresultaten("a");
    expect(await leraar.inzendingen("t")).toEqual([]);
    expect(await leraar.quizresultaten("a")).toEqual([]);
  });

  it("een beheerder houdt de lijst van beheerders bij", async () => {
    await maakBeheerder(omgeving);
    const beheerder = als("beheerder");
    await beheerder.voegBeheerderToe("collega@voorbeeld.school", "beheerder@voorbeeld.school");
    expect((await beheerder.beheerders()).map((b) => b.adres)).toEqual([
      "beheerder@voorbeeld.school",
      "collega@voorbeeld.school",
    ]);
    await expect(als("leraar").beheerders()).rejects.toThrow();
    await expect(als("leraar").voegBeheerderToe("leraar@voorbeeld.school", "leraar@voorbeeld.school")).rejects.toThrow();
    await beheerder.verwijderBeheerder("collega@voorbeeld.school");
    expect(await beheerder.beheerders()).toHaveLength(1);
  });

  it("de maker past een oefening aan met dezelfde code; een collega kan dat niet", async () => {
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenOefening("a", { cover: { soort: "afbeelding", url: "https://x.be/a.jpg" } })]);
    const oud = (await leraar.oefening("a"))!;
    const { cover: _weg, ...zonderCover } = oud;
    void _weg;

    await leraar.vervangOefening({ ...zonderCover, title: "Hoofdsteden van Azië" } as Exercise);
    const nieuw = await leraar.oefening("a");
    expect(nieuw?.title).toBe("Hoofdsteden van Azië");
    expect(nieuw?.cover).toBeUndefined();
    expect(await als("anoniem").viaCode("OEFA")).toEqual({ soort: "oefening", id: "a" });

    // Een collega mag het materiaal zien, maar niet overschrijven.
    await expect(als("collega").vervangOefening({ ...oud, title: "Gekaapt" })).rejects.toThrow();
    expect((await leraar.oefening("a"))?.title).toBe("Hoofdsteden van Azië");
  });

  it("exit tickets en quizresultaten: een cursist stuurt in, de maker leest", async () => {
    const leraar = als("leraar");
    await leraar.maakOefeningen([eenOefening("a"), eenTicket("t")]);

    const cursist = als("anoniem");
    await cursist.stuurInzending("t", ["Goed", "Minder"]);
    await cursist.stuurInzending("t", ["Prima"]);
    await cursist.stuurQuizresultaat("a", ["q1"], 5);
    // Bij een andere werkvorm, of bij een oefening die niet bestaat, komt niets terecht.
    await expect(cursist.stuurInzending("a", ["Goed"])).rejects.toThrow();
    await expect(cursist.stuurQuizresultaat("t", ["q1"], 5)).rejects.toThrow();
    await expect(cursist.stuurInzending("bestaat-niet", ["Goed"])).rejects.toThrow();

    const inzendingen = await leraar.inzendingen("t");
    expect(inzendingen).toHaveLength(2);
    expect(new Set(inzendingen.map((i) => i.id)).size).toBe(2);
    expect(await leraar.quizresultaten("a")).toMatchObject([{ foutVragen: ["q1"], aantalVragen: 5 }]);
    await expect(cursist.inzendingen("t")).rejects.toThrow();
  });

  it("gespreid herhalen blijft van de cursist zelf", async () => {
    const cursist = als("cursist");
    const item = { id: "o1_k1", oefeningId: "o1", kaartId: "k1", doos: 2, volgende: "2026-10-12", bijgewerkt: NU } as unknown as Herhaling;
    await cursist.bewaarHerhaling(UID.cursist, item);
    await cursist.bewaarHerhaling(UID.cursist, { ...item, doos: 3 } as Herhaling);
    expect(await cursist.herhalingen(UID.cursist)).toMatchObject([{ id: "o1_k1", doos: 3 }]);
    await expect(als("leraar").herhalingen(UID.cursist)).rejects.toThrow();
  });

  it("de voortgang in een Woordrace blijft van de cursist zelf", async () => {
    const cursist = als("cursist");
    expect(await cursist.raceVoortgang(UID.cursist, "race-1")).toBeNull();
    await cursist.bewaarRaceVoortgang(UID.cursist, "race-1", { stand: { "rw-1": 2 } });
    await cursist.bewaarRaceVoortgang(UID.cursist, "race-1", { piloot: "vos", stand: { "rw-1": 3 } });
    expect(await cursist.raceVoortgang(UID.cursist, "race-1")).toEqual({ piloot: "vos", stand: { "rw-1": 3 } });
    await expect(als("leraar").raceVoortgang(UID.cursist, "race-1")).rejects.toThrow();
  });

  it("Mijn oefeningen: wat de cursist opent komt op zijn plank, een map volgt hij", async () => {
    const cursist = als("cursist");
    await cursist.meldGeopend(UID.cursist, { id: "o1", title: "Hoofdsteden", type: "quiz" });
    await cursist.meldGeopend(UID.cursist, { id: "o2", title: "Woorden", type: "flashcard" });
    await cursist.meldGeopend(UID.cursist, { id: "o1", title: "Hoofdsteden van Europa", type: "quiz" });
    const plank = await cursist.plank(UID.cursist);
    // Laatst geopend eerst, met de teller en de nieuwste titel.
    expect(plank.map((p) => p.id)).toEqual(["o1", "o2"]);
    expect(plank[0]).toMatchObject({ titel: "Hoofdsteden van Europa", keren: 2 });
    expect(plank[0].toegevoegdOp <= plank[0].laatstGeopend).toBe(true);

    await cursist.haalVanPlank(UID.cursist, "o2");
    expect((await cursist.plank(UID.cursist)).map((p) => p.id)).toEqual(["o1"]);

    await cursist.volgMap(UID.cursist, { id: "m1", title: "Les 1" });
    expect(await cursist.gevolgdeMappen(UID.cursist)).toMatchObject([{ id: "m1", titel: "Les 1" }]);
    await cursist.ontvolgMap(UID.cursist, "m1");
    expect(await cursist.gevolgdeMappen(UID.cursist)).toEqual([]);

    await expect(als("leraar").plank(UID.cursist)).rejects.toThrow();
    await expect(als("leraar").gevolgdeMappen(UID.cursist)).rejects.toThrow();
  });

  it("een eigen lijst: bewaren, aanpassen en wissen, met haar herhalingen erbij", async () => {
    const cursist = als("cursist");
    const lijst = {
      id: "eigen-abc123def456",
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
    await cursist.bewaarEigenLijst(UID.cursist, lijst);
    await cursist.bewaarEigenLijst(UID.cursist, { ...lijst, titel: "Woorden les 4", bijgewerktOp: "2026-10-10T10:00:00.000Z" });
    expect(await cursist.eigenLijsten(UID.cursist)).toMatchObject([{ id: lijst.id, titel: "Woorden les 4" }]);
    expect((await cursist.eigenLijst(UID.cursist, lijst.id))?.kaarten).toHaveLength(2);
    expect(await cursist.eigenLijst(UID.cursist, "eigen-bestaatniet")).toBeNull();
    await expect(als("leraar").eigenLijst(UID.cursist, lijst.id)).rejects.toThrow();

    const herhaling = (oefeningId: string) =>
      ({ id: `${oefeningId}__k1`, oefeningId, kaartId: "k1", doos: 1, volgende: "2026-10-12", bijgewerkt: NU }) as Herhaling;
    await cursist.bewaarHerhalingen(UID.cursist, [herhaling(lijst.id), herhaling("o1")]);
    await cursist.wisEigenLijst(UID.cursist, lijst.id);
    expect(await cursist.eigenLijsten(UID.cursist)).toEqual([]);
    // Alleen de kaarten van de gewiste lijst verdwijnen uit de herhaalplanning.
    expect((await cursist.herhalingen(UID.cursist)).map((h) => h.oefeningId)).toEqual(["o1"]);
  });
});

describe("vakgroepen en eigen instellingen", () => {
  const MET_ADRES = { ...LERAAR, adres: EMAIL.leraar };
  const COLLEGA = { id: UID.collega, naam: "Jan Janssens", adres: EMAIL.collega };
  const groep: Vakgroep = {
    id: "g1",
    naam: "Frans",
    leden: [EMAIL.leraar],
    creatorId: UID.leraar,
    creatorName: LERAAR.naam,
    createdAt: NU,
  };

  it("wat met een vakgroep gedeeld is, zien alleen haar leden in hun overzicht", async () => {
    await maakBeheerder(omgeving);
    const leraar = als("leraar");
    const collega = als("collega");
    await leraar.maakVakgroep(groep);
    await leraar.maakOefeningen([
      eenOefening("a", { visibility: "groep", groepId: "g1" }),
      eenOefening("b", { visibility: "prive" }),
    ]);
    expect((await leraar.zichtbareOefeningen(MET_ADRES)).map((ex) => ex.id).sort()).toEqual(["a", "b"]);
    // Nog geen lid: de collega ziet niets, en kan zichzelf niet toevoegen.
    expect(await collega.vakgroepen(EMAIL.collega)).toEqual([]);
    expect(await collega.zichtbareOefeningen(COLLEGA)).toEqual([]);
    await expect(collega.wijzigVakgroep("g1", { leden: [EMAIL.leraar, EMAIL.collega] })).rejects.toThrow();

    await leraar.wijzigVakgroep("g1", { leden: [EMAIL.leraar, EMAIL.collega] });
    expect(await collega.vakgroepen(EMAIL.collega)).toMatchObject([{ id: "g1", naam: "Frans" }]);
    expect((await collega.zichtbareOefeningen(COLLEGA)).map((ex) => ex.id)).toEqual(["a"]);
    // Een beheerder die niet in de groep zit, ziet het evenmin.
    expect(await als("beheerder").zichtbareOefeningen({ ...BEHEERDER, adres: EMAIL.beheerder })).toEqual([]);

    // Terug op privé: de groep verdwijnt van de oefening, en de collega ziet ze niet meer.
    await leraar.deelOefening("a", "prive");
    expect(await leraar.oefening("a")).not.toHaveProperty("groepId");
    expect(await collega.zichtbareOefeningen(COLLEGA)).toEqual([]);
    await leraar.deelOefening("a", "groep", "g1");
    expect((await collega.zichtbareOefeningen(COLLEGA)).map((ex) => ex.groepId)).toEqual(["g1"]);
    await leraar.deelOefening("a", "organisatie");
    expect(await leraar.oefening("a")).toMatchObject({ visibility: "organisatie" });
    expect(await leraar.oefening("a")).not.toHaveProperty("groepId");

    await collega.verlaatVakgroep("g1", EMAIL.collega);
    expect(await collega.vakgroepen(EMAIL.collega)).toEqual([]);
    await expect(collega.verwijderVakgroep("g1")).rejects.toThrow();
    await leraar.verwijderVakgroep("g1");
    expect(await leraar.vakgroepen(EMAIL.leraar)).toEqual([]);
  });

  it("een leraar vindt zijn klaslijst terug; een collega leest ze niet", async () => {
    const leraar = als("leraar");
    let gezien: (EigenKlaslijst & { bijgewerkt: string }) | null | undefined;
    const stop = leraar.volgEigen<EigenKlaslijst>(UID.leraar, "klaslijst", (data) => (gezien = data));
    await tot(() => gezien, (data) => data === null);
    await leraar.bewaarEigen(UID.leraar, "klaslijst", { tekst: "An, Jan", afwezig: ["Jan"], bijgewerkt: NU });
    await tot(() => gezien, (data) => !!data);
    expect(gezien).toEqual({ tekst: "An, Jan", afwezig: ["Jan"], bijgewerkt: NU });
    stop();
    await expect(
      als("collega").bewaarEigen(UID.leraar, "klaslijst", { tekst: "", afwezig: [], bijgewerkt: NU })
    ).rejects.toThrow();
  });

  it("na een quiz gaan alle vragen in één keer naar de herhaalplanning van de cursist", async () => {
    const cursist = als("cursist");
    const items = ["q1", "q2", "q3"].map(
      (kaartId) => ({ id: `o1__${kaartId}`, oefeningId: "o1", kaartId, doos: 1, volgende: "2026-10-12", bijgewerkt: NU }) as Herhaling
    );
    await cursist.bewaarHerhalingen(UID.cursist, items);
    expect((await cursist.herhalingen(UID.cursist)).map((h) => h.kaartId).sort()).toEqual(["q1", "q2", "q3"]);
  });
});

describe("mappen", () => {
  it("een persoonlijke map in een eigen map; bij verwijderen schuift de submap op", async () => {
    const leraar = als("leraar");
    await leraar.maakMap(eenMap("vak"));
    await leraar.maakMap(eenMap("les", { bovenMapId: "vak" }));
    await leraar.maakMap(eenMap("deel", { bovenMapId: "les" }));

    await leraar.verwijderMap("les");
    expect((await leraar.map("deel"))?.bovenMapId).toBe("vak");
    await leraar.verplaatsMap("deel", null);
    expect((await leraar.map("deel"))?.bovenMapId).toBeUndefined();
  });

  it("een leraar beheert zijn eigen mappen en verplaatst een oefening", async () => {
    const leraar = als("leraar");
    await leraar.maakMap(eenMap("van", { exerciseIds: ["x", "y"] }));
    await leraar.maakMap(eenMap("naar"));

    expect((await leraar.eigenMappen(LERAAR)).map((m) => m.id).sort()).toEqual(["naar", "van"]);
    expect(await als("anoniem").viaCode("mapvan")).toEqual({ soort: "map", id: "van" });

    await leraar.verplaatsOefening("x", "van", "naar");
    await leraar.wijzigMap("naar", { title: "Les 2" });
    expect((await leraar.map("van"))?.exerciseIds).toEqual(["y"]);
    expect(await leraar.map("naar")).toMatchObject({ title: "Les 2", exerciseIds: ["x"] });

    await leraar.verwijderMap("van");
    expect(await leraar.map("van")).toBeNull();
    expect(await als("anoniem").viaCode("MAPVAN")).toBeNull();
  });

  it("een beheerder ordent organisatiemappen; submappen schuiven mee omhoog", async () => {
    await maakBeheerder(omgeving);
    const beheerder = als("beheerder");
    const org = { organisatie: true, creatorId: UID.beheerder, creatorName: BEHEERDER.naam };
    await beheerder.maakMap(eenMap("boven", { ...org, title: "Talen" }));
    await beheerder.maakMap(eenMap("midden", { ...org, title: "Frans", bovenMapId: "boven" }));
    await beheerder.maakMap(eenMap("onder", { ...org, title: "Niveau 1", bovenMapId: "midden" }));

    expect((await als("leraar").organisatieMappen()).map((m) => m.title)).toEqual(["Frans", "Niveau 1", "Talen"]);
    // Een organisatiemap is niet persoonlijk, ook niet voor wie ze aanmaakte.
    expect(await beheerder.eigenMappen(BEHEERDER)).toEqual([]);

    await beheerder.verwijderMap("midden");
    expect((await beheerder.map("onder"))?.bovenMapId).toBe("boven");

    await beheerder.verplaatsMap("onder", null);
    expect(await beheerder.map("onder")).not.toHaveProperty("bovenMapId");
    await beheerder.verplaatsMap("onder", "boven");
    expect((await beheerder.map("onder"))?.bovenMapId).toBe("boven");
  });
});

describe("live in de klas", () => {
  it("een leraar vindt zijn sessies terug en haalt er een weg, met wat erin zat", async () => {
    const leraar = als("leraar");
    await leraar.startSessie(eenSessie({ type: "bord", bord: STANDAARD_BORD }));
    await leraar.startSessie(eenSessie({ code: "654321", gestartOp: "2026-10-10T10:00:00.000Z" }));
    const kaartje = { id: "k1", apparaat: "t1", soort: "tekst", tekst: "Hallo", status: "zichtbaar", op: NU } as unknown as BordItem;
    await als("anoniem").stuurBordItem(CODE, kaartje);

    expect((await leraar.eigenSessies(UID.leraar)).map((s) => s.code)).toEqual(["654321", CODE]);
    await expect(als("collega").eigenSessies(UID.leraar)).rejects.toThrow();

    await expect(als("collega").wisSessie(CODE)).rejects.toThrow();
    await leraar.wisSessie(CODE);
    expect((await leraar.eigenSessies(UID.leraar)).map((s) => s.code)).toEqual(["654321"]);
    await metRegelsUit(omgeving, async (d) => {
      expect((await getDoc(doc(d, `sessies/${CODE}/bord/k1`))).exists()).toBe(false);
    });
  });

  it("een sessie en wat een toestel instuurt, krijgen een vervaldatum van dertig dagen", async () => {
    await als("leraar").startSessie(eenSessie());
    await als("anoniem").stuurAntwoord("123456", { apparaat: "t1", optie: 1, op: NU });

    const dagen = async (pad: string) => {
      let vervalt: Timestamp | undefined;
      await metRegelsUit(omgeving, async (d) => {
        vervalt = (await getDoc(doc(d, pad))).data()?.vervalt;
      });
      expect(vervalt).toBeInstanceOf(Timestamp);
      return ((vervalt?.toMillis() ?? 0) - Date.now()) / (24 * 60 * 60 * 1000);
    };
    for (const pad of ["sessies/123456", "sessies/123456/antwoorden/t1"]) {
      const over = await dagen(pad);
      expect(over).toBeGreaterThan(29);
      expect(over).toBeLessThan(31);
    }
  });

  it("een stemming: het bord volgt, een toestel stemt één keer", async () => {
    const leraar = als("leraar");
    await leraar.startSessie(eenSessie());

    const toestel = als("anoniem");
    const gezien: (LiveSessie | null)[] = [];
    const tellingen: number[] = [];
    const stoppen = [
      toestel.volgSessie(CODE, (s) => gezien.push(s)),
      leraar.volgAntwoorden(CODE, (lijst) => tellingen.push(lijst.length)),
    ];
    await tot(() => gezien.at(-1), (s) => s?.status === "actief");

    await toestel.stuurAntwoord(CODE, { apparaat: "toestel-a", optie: 1, op: NU });
    await expect(toestel.stuurAntwoord(CODE, { apparaat: "toestel-a", optie: 2, op: NU })).rejects.toThrow();
    await tot(() => tellingen.at(-1), (n) => n === 1);

    await leraar.wijzigSessie(CODE, { status: "afgesloten" });
    await tot(() => gezien.at(-1), (s) => s?.status === "afgesloten");
    await expect(toestel.stuurAntwoord(CODE, { apparaat: "toestel-b", optie: 0, op: NU })).rejects.toThrow();
    stoppen.forEach((stop) => stop());
  });

  it("een quizwedstrijd: meedoen, punten van het bord, één antwoord per vraag", async () => {
    const leraar = als("leraar");
    const toestel = als("anoniem");
    await leraar.startSessie(eenSessie({ type: "quiz", opties: [], quiz: WEDSTRIJD_WACHT }));

    const speler: WedstrijdSpeler = { apparaat: "t1", bijnaam: "Vos", op: NU };
    await toestel.meldSpeler(CODE, speler);

    const spelers: WedstrijdSpeler[][] = [];
    const eigen: (WedstrijdSpeler | null)[] = [];
    const antwoorden: number[] = [];
    const stoppen = [
      leraar.volgSpelers(CODE, (lijst) => spelers.push(lijst)),
      toestel.volgSpeler(CODE, "t1", (s) => eigen.push(s)),
      leraar.volgWedstrijdAntwoorden(CODE, 0, (lijst) => antwoorden.push(lijst.length)),
    ];
    await tot(() => spelers.at(-1), (lijst) => lijst?.length === 1);

    await leraar.werkSpelersBij(CODE, [{ ...speler, punten: 100, plaats: 1 }]);
    await tot(() => eigen.at(-1), (s) => s?.punten === 100);

    await leraar.wijzigSessie(CODE, { quiz: WEDSTRIJD_VRAAG } as unknown as Partial<LiveSessie>);
    await toestel.stuurWedstrijdAntwoord(CODE, { apparaat: "t1", vraagNr: 0, keuze: [0], op: NU });
    await expect(
      toestel.stuurWedstrijdAntwoord(CODE, { apparaat: "t1", vraagNr: 0, keuze: [1], op: NU })
    ).rejects.toThrow();
    await tot(() => antwoorden.at(-1), (n) => n === 1);

    await leraar.verwijderSpeler(CODE, "t1");
    await tot(() => eigen.at(-1), (s) => s === null);
    stoppen.forEach((stop) => stop());
  });

  it("een whiteboard: een cursist ziet alleen wat zichtbaar is, de leraar keurt goed", async () => {
    const leraar = als("leraar");
    const toestel = als("anoniem");
    await leraar.startSessie(eenSessie({ type: "bord", opties: [], bord: { ...STANDAARD_BORD, nakijken: true } }));

    const kaart = { id: "k1", apparaat: "t1", soort: "tekst", status: "wacht", op: NU, tekst: "Een idee" } as unknown as BordItem;
    await toestel.stuurBordItem(CODE, kaart);

    const voorHost: BordItem[][] = [];
    const voorCursist: BordItem[][] = [];
    const stoppen = [
      leraar.volgBord(CODE, true, (items) => voorHost.push(items)),
      toestel.volgBord(CODE, false, (items) => voorCursist.push(items)),
    ];
    await tot(() => voorHost.at(-1), (items) => items?.length === 1);
    await tot(() => voorCursist.at(-1), (items) => items?.length === 0);

    await leraar.wijzigBordItem(CODE, "k1", { status: "zichtbaar" } as Partial<BordItem>);
    await tot(() => voorCursist.at(-1), (items) => items?.length === 1);

    await leraar.verwijderBordItem(CODE, "k1");
    await tot(() => voorHost.at(-1), (items) => items?.length === 0);
    stoppen.forEach((stop) => stop());

    // Zonder de voorwaarde "zichtbaar" weigeren de regels een cursist; dat komt binnen als fout.
    let geweigerd = false;
    const stop = toestel.volgBord(CODE, true, () => {}, () => (geweigerd = true));
    await tot(() => geweigerd, (waarde) => waarde);
    stop();
  });

  it("teken uit je geheugen: een toestel stuurt in, de leraar ziet en verwijdert", async () => {
    const leraar = als("leraar");
    const toestel = als("anoniem");
    const tekenen = { nr: 1, aantal: 3, naam: "Vlag van Zweden", seconden: 60, gestartOp: NU, namen: "anoniem" };
    await leraar.startSessie(eenSessie({ type: "tekenen", opties: [], tekenen }));

    const tekening = { id: "t1_1", apparaat: "t1", nr: 1, beeld: PNG_DATA_URL, seconden: 42, op: NU } as unknown as Tekening;
    await toestel.stuurTekening(CODE, tekening);
    await expect(toestel.stuurTekening(CODE, tekening)).rejects.toThrow();

    const gezien: Tekening[][] = [];
    const stop = leraar.volgTekeningen(CODE, (lijst) => gezien.push(lijst));
    await tot(() => gezien.at(-1), (lijst) => lijst?.length === 1);
    await leraar.verwijderTekening(CODE, "t1_1");
    await tot(() => gezien.at(-1), (lijst) => lijst?.length === 0);
    stop();
  });
});
