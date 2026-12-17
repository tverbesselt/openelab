import type {
  Beheerder,
  BordItem,
  Exercise,
  GevolgdeMap,
  PlankItem,
  OefeningKort,
  Herhaling,
  RaceVoortgang,
  Inzending,
  Lesmap,
  LiveAntwoord,
  LiveSessie,
  Tekening,
  Quizresultaat,
  Vakgroep,
  VorigeVersie,
  WedstrijdAntwoord,
  WedstrijdSpeler,
} from "@/lib/types";
import { vulInhoudAan } from "@/lib/oefeningInhoud";
import { SCHRIJFWERK_BEWAARDAGEN, type Schrijfwerk } from "@/lib/schrijven";
import type { EigenLijst } from "@/lib/eigenLijsten";
import type { Databank, Document, Schrijfactie, Waar } from "./databank";
import type { Opslag, CodeDoel } from "./types";

/*
 * De opslag van Open E-lab, één keer geschreven. Ze weet welke verzamelingen er zijn en wat
 * er samen moet veranderen; de databank eronder (Firestore of localStorage) weet alleen
 * hoe je een document leest en schrijft.
 *
 * Verzamelingen (zie firestore.rules voor wie wat mag):
 *   oefeningen/{id}                 het materiaal zelf
 *   overzicht/{id}                  dezelfde oefening zonder inhoud, voor de lijsten van leraren
 *   oefeningen/{id}/inzendingen/{id} exit tickets, alleen leesbaar voor de maker
 *   oefeningen/{id}/resultaten/{id} anonieme quizresultaten, alleen voor de maker
 *   oefeningen/{id}/schrijfwerk/{apparaat}  schrijfopdracht: tekst, logboek en gesprek met de assistent, alleen voor de maker;
 *                                   vervalt 180 dagen na de laatste keer bewaren
 *   oefeningen/{id}/schrijfhulp/{apparaat}  schrijfassistent: tellers, alleen de server schrijft
 *   oefeningen/{id}/versies/vorige  de oefening van vóór de laatste aanpassing
 *   mappen/{id}                     lesmappen, persoonlijk of van de organisatie
 *   beheerders/{e-mail}             wie mee beheert (Beheer > Beheerders)
 *   testers/{e-mail}                wie ziet wat uit staat maar open is voor testers (Beheer > Testers)
 *   vakgroepen/{id}                 collega's die onder elkaar materiaal delen
 *   leraren/{uid}/bewaard/{naam}    de eigen klaslijst en het eigen digibord van een leraar
 *   codes/{CODE}                    code van zes tekens -> oefening of map
 *   sessies/{pincode}               een live-sessie op het digibord; vervalt na 30 dagen,
 *                                   met alles wat eronder staat
 *   sessies/{pincode}/antwoorden/{apparaat}  één antwoord per toestel
 *   sessies/{pincode}/spelers/{apparaat}     quizwedstrijd: bijnaam en punten
 *   sessies/{pincode}/quizantwoorden/{apparaat}_{vraag}  quizwedstrijd: één antwoord per vraag
 *   sessies/{pincode}/bord/{id}              whiteboard: één kaartje per document
 *   sessies/{pincode}/tekeningen/{apparaat}_{nr}  teken uit je geheugen: één tekening per opdracht
 *   herhalingen/{uid}/items/{id}    de eigen herhaalplanning van een cursist
 *   racevoortgang/{uid}/items/{oefening}  hoe ver een cursist staat in een Woordrace
 *   cursisten/{uid}/plank/{oefeningId}  Mijn oefeningen: wat de cursist opende
 *   cursisten/{uid}/gevolgd/{mapId} Mijn oefeningen: de mappen die de cursist volgt
 *   cursisten/{uid}/lijsten/{id}    een eigen lijst van de cursist, alleen voor hem
 *
 * Dat een toestel maar één keer stemt, of dat een bord gesloten is, bewaakt de databank:
 * bij Firestore de regels, in de demomodus lokaleRegels.ts.
 */

const OEFENINGEN = "oefeningen";
const OVERZICHT = "overzicht";
const MAPPEN = "mappen";
const CODES = "codes";
const SESSIES = "sessies";
const HERHALINGEN = "herhalingen";
const RACEVOORTGANG = "racevoortgang";
const BEHEERDERS = "beheerders";
const TESTERS = "testers";
const VAKGROEPEN = "vakgroepen";
const LERAREN = "leraren";
const CURSISTEN = "cursisten";

/** Hoe lang verwijderd materiaal in de prullenbak blijft voor het voorgoed verdwijnt. */
export const PRULLENBAK_DAGEN = 30;

/** Firestore schrijft hoogstens 500 documenten in één beweging; we blijven er ruim onder. */
const PER_KEER = 400;

function isVerlopen(verwijderdOp: string, nu = Date.now()): boolean {
  return nu - new Date(verwijderdOp).getTime() > PRULLENBAK_DAGEN * 24 * 60 * 60 * 1000;
}

/**
 * Hoe lang een live-sessie en wat cursisten erin instuurden, bewaard blijft. De regels
 * aanvaarden geen latere vervaldatum dan 40 dagen.
 */
export const SESSIE_BEWAARDAGEN = 30;

interface CodeDocument {
  soort: "oefening" | "map";
  doelId: string;
}

function nieuwsteEerst<T extends { createdAt: string }>(lijst: T[]): T[] {
  return [...lijst].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function alsOefening({ id, data }: Document<Exercise>): Exercise {
  return vulInhoudAan({ ...data, id });
}

function alsMap({ id, data }: Document<Lesmap>): Lesmap {
  return { ...data, id };
}

const codePad = (code: string) => `${CODES}/${code.toUpperCase()}`;

/**
 * `kortVan` maakt van een oefening haar regel in het overzicht. De opslag krijgt die functie
 * mee, omdat alleen het register van de werkvormen weet hoe je de items telt.
 */
export function maakOpslag(db: Databank, kortVan: (ex: Exercise) => OefeningKort): Opslag {
  const overzicht = async (waar: Waar[]) =>
    (await db.lijst<OefeningKort>(OVERZICHT, waar)).map(({ id, data }) => ({ ...data, id }));
  const mappen = async (waar: Waar[]) => (await db.lijst<Lesmap>(MAPPEN, waar)).map(alsMap);
  const gegevens = async <T>(verzameling: string, waar?: Waar[]) =>
    (await db.lijst<T>(verzameling, waar)).map((document) => document.data);
  const vakgroepen = async (adres: string) =>
    (await db.lijst<Vakgroep>(VAKGROEPEN, [["leden", adres.trim().toLowerCase(), "bevat"]]))
      .map(({ id, data }): Vakgroep => ({ ...data, id }))
      .sort((a, b) => a.naam.localeCompare(b.naam, "nl"));

  /* Een lijst van collega's op aanmeldadres: de beheerders en de testers. */
  const adressen = async (verzameling: string) =>
    (await db.lijst<Omit<Beheerder, "adres">>(verzameling))
      .map(({ id, data }): Beheerder => ({ ...data, adres: id }))
      .sort((a, b) => a.adres.localeCompare(b.adres));
  const voegAdresToe = (verzameling: string, adres: string, door: string) =>
    db.schrijf({
      soort: "maak",
      pad: `${verzameling}/${adres.trim().toLowerCase()}`,
      data: { toegevoegdDoor: door, op: new Date().toISOString() },
    });
  const verwijderAdres = (verzameling: string, adres: string) =>
    db.schrijf({ soort: "wis", pad: `${verzameling}/${adres.trim().toLowerCase()}` });

  /** Wis een hele deelverzameling, in stukken die Firestore in één keer aankan. */
  const wisAlles = async (verzameling: string) => {
    const lijst = await db.lijst<object>(verzameling);
    for (let i = 0; i < lijst.length; i += PER_KEER) {
      await db.schrijf(
        ...lijst.slice(i, i + PER_KEER).map(({ id }): Schrijfactie => ({ soort: "wis", pad: `${verzameling}/${id}` }))
      );
    }
  };

  /** Hetzelfde, maar wie de verzameling niet mag lezen, laat ze gewoon staan. */
  const wisAllesAlsHetMag = (verzameling: string) => wisAlles(verzameling).catch(() => {});

  const wisOefening = async (id: string) => {
    const pad = `${OEFENINGEN}/${id}`;
    const bestaand = await db.lees<Exercise>(pad);
    // Eerst wat eronder hangt: zodra de oefening weg is, weten de regels niet meer van wie
    // het was.
    await Promise.all([
      wisAllesAlsHetMag(`${pad}/inzendingen`),
      wisAllesAlsHetMag(`${pad}/resultaten`),
      wisAllesAlsHetMag(`${pad}/schrijfwerk`),
      wisAllesAlsHetMag(`${pad}/schrijfhulp`),
      wisAllesAlsHetMag(`${pad}/versies`),
    ]);
    const acties: Schrijfactie[] = [
      { soort: "wis", pad },
      { soort: "wis", pad: `${OVERZICHT}/${id}` },
    ];
    if (bestaand?.shareCode) acties.push({ soort: "wis", pad: codePad(bestaand.shareCode) });
    await db.schrijf(...acties);
  };

  /**
   * Schrijven in een live-sessie: alles wat er nieuw in komt, krijgt een vervaldatum. Zo
   * blijven antwoorden, bijnamen, kaartjes en tekeningen van cursisten niet voorgoed staan.
   */
  const inSessie = (...acties: Schrijfactie[]) =>
    db.schrijf(
      ...acties.map((actie) =>
        actie.soort === "zet" || actie.soort === "maak" ? { ...actie, vervaltNa: SESSIE_BEWAARDAGEN } : actie
      )
    );

  return {
    /* Materiaal */

    async zichtbareOefeningen(kijker) {
      // Het overzicht is er alleen voor wie aangemeld is; de regels eisen een leraar.
      if (!kijker?.id) return [];
      // Lukt het ophalen van de vakgroepen niet, dan blijft de rest van de bibliotheek werken.
      const groepen = kijker.adres ? await vakgroepen(kijker.adres).catch(() => []) : [];
      // Gerichte vragen in plaats van één brede: de regels laten geen lijst toe die ook
      // privé materiaal van collega's zou bevatten.
      const resultaten = await Promise.all([
        overzicht([["visibility", "organisatie"]]),
        overzicht([["creatorId", kijker.id]]),
        ...groepen.map((groep) =>
          overzicht([["visibility", "groep"], ["groepId", groep.id]]).catch(() => [])
        ),
      ]);

      const perId = new Map<string, OefeningKort>();
      for (const lijst of resultaten) {
        for (const ex of lijst) perId.set(ex.id, ex);
      }
      // Wat in de prullenbak zit, staat in geen enkele lijst.
      return nieuwsteEerst([...perId.values()].filter((ex) => !ex.verwijderdOp));
    },

    async eigenOefeningen(eigenaar) {
      if (!eigenaar?.id) return [];
      const lijst = await db.lijst<Exercise>(OEFENINGEN, [["creatorId", eigenaar.id]]);
      return nieuwsteEerst(lijst.map(alsOefening).filter((ex) => !ex.verwijderdOp));
    },

    async oefening(id) {
      const data = await db.lees<Exercise>(`${OEFENINGEN}/${id}`);
      return data ? alsOefening({ id, data }) : null;
    },

    async maakOefeningen(nieuwe) {
      await db.schrijf(
        ...nieuwe.flatMap((ex): Schrijfactie[] => [
          { soort: "zet", pad: `${OEFENINGEN}/${ex.id}`, data: ex },
          { soort: "zet", pad: `${OVERZICHT}/${ex.id}`, data: kortVan(ex) },
          {
            soort: "zet",
            pad: codePad(ex.shareCode),
            data: { soort: "oefening", doelId: ex.id, creatorId: ex.creatorId ?? null },
          },
        ])
      );
    },

    async wijzigOefening(id, wijziging) {
      const pad = `${OEFENINGEN}/${id}`;
      const bestaand = await db.lees<Exercise>(pad);
      if (!bestaand) return;
      // De regel in het overzicht volgt altijd mee, en staat er ook als ze nog ontbrak.
      const nieuw = alsOefening({ id, data: { ...bestaand, ...wijziging } as Exercise });
      await db.schrijf(
        { soort: "wijzig", pad, data: wijziging },
        { soort: "zet", pad: `${OVERZICHT}/${id}`, data: kortVan(nieuw) }
      );
    },

    async vervangOefening(oefening) {
      const pad = `${OEFENINGEN}/${oefening.id}`;
      const bestaand = await db.lees<Exercise>(pad);
      if (!bestaand) throw new Error("Deze oefening bestaat niet meer.");
      // De code hoort bij de oefening; een aanpassing mag ze niet loskoppelen.
      if (bestaand.shareCode !== oefening.shareCode) throw new Error("De code van een oefening verandert niet.");
      const vorige: VorigeVersie = { oefening: { ...bestaand, id: oefening.id }, bewaardOp: new Date().toISOString() };
      await db.schrijf(
        // Wat er stond, blijft één aanpassing lang bewaard: zo is een vergissing terug te draaien.
        { soort: "zet", pad: `${pad}/versies/vorige`, data: vorige },
        { soort: "zet", pad, data: oefening },
        { soort: "zet", pad: `${OVERZICHT}/${oefening.id}`, data: kortVan(alsOefening({ id: oefening.id, data: oefening })) }
      );
    },

    async deelOefening(id, zichtbaarheid, groepId) {
      const pad = `${OEFENINGEN}/${id}`;
      const bestaand = await db.lees<Exercise>(pad);
      if (!bestaand) return;
      const metGroep = zichtbaarheid === "groep" && !!groepId;
      if (zichtbaarheid === "groep" && !metGroep) throw new Error("Kies een vakgroep.");
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- de oude groep verdwijnt
      const { groepId: oudeGroep, ...rest } = bestaand;
      const nieuw = { ...rest, visibility: zichtbaarheid, ...(metGroep && { groepId }) } as Exercise;
      await db.schrijf(
        metGroep
          ? { soort: "wijzig", pad, data: { visibility: zichtbaarheid, groepId } }
          : { soort: "wijzig", pad, data: { visibility: zichtbaarheid }, weg: ["groepId"] },
        { soort: "zet", pad: `${OVERZICHT}/${id}`, data: kortVan(alsOefening({ id, data: nieuw })) }
      );
    },

    async vorigeVersie(id) {
      const versie = await db.lees<VorigeVersie>(`${OEFENINGEN}/${id}/versies/vorige`).catch(() => null);
      return versie ? { ...versie, oefening: alsOefening({ id, data: versie.oefening }) } : null;
    },

    async herstelVorigeVersie(id) {
      const pad = `${OEFENINGEN}/${id}`;
      const [nu, versie] = await Promise.all([
        db.lees<Exercise>(pad),
        db.lees<VorigeVersie>(`${pad}/versies/vorige`),
      ]);
      if (!nu || !versie) throw new Error("Er is geen vorige versie.");
      // De inhoud komt terug; van wie het is, wie het ziet en de code blijven zoals nu.
      const terug = {
        ...versie.oefening,
        id,
        creatorId: nu.creatorId,
        creatorName: nu.creatorName,
        visibility: nu.visibility,
        groepId: nu.groepId,
        shareCode: nu.shareCode,
      } as Exercise;
      if (!terug.groepId) delete terug.groepId;
      const vorige: VorigeVersie = { oefening: { ...nu, id }, bewaardOp: new Date().toISOString() };
      await db.schrijf(
        { soort: "zet", pad: `${pad}/versies/vorige`, data: vorige },
        { soort: "zet", pad, data: terug },
        { soort: "zet", pad: `${OVERZICHT}/${id}`, data: kortVan(alsOefening({ id, data: terug })) }
      );
      return alsOefening({ id, data: terug });
    },

    async verwijderOefening(id) {
      const pad = `${OEFENINGEN}/${id}`;
      const bestaand = await db.lees<Exercise>(pad);
      if (!bestaand) return;
      const verwijderdOp = new Date().toISOString();
      await db.schrijf(
        { soort: "wijzig", pad, data: { verwijderdOp } },
        { soort: "zet", pad: `${OVERZICHT}/${id}`, data: kortVan(alsOefening({ id, data: { ...bestaand, verwijderdOp } })) }
      );
    },

    async herstelOefening(id) {
      const pad = `${OEFENINGEN}/${id}`;
      const bestaand = await db.lees<Exercise>(pad);
      if (!bestaand) throw new Error("Deze oefening bestaat niet meer.");
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- het veld verdwijnt
      const { verwijderdOp, ...terug } = bestaand;
      await db.schrijf(
        { soort: "wijzig", pad, weg: ["verwijderdOp"] },
        { soort: "zet", pad: `${OVERZICHT}/${id}`, data: kortVan(alsOefening({ id, data: terug as Exercise })) }
      );
    },

    wisOefening,

    async prullenbak(kijker, alsBeheerder) {
      if (!kijker?.id) return [];
      const resultaten = await Promise.all([
        overzicht([["creatorId", kijker.id]]),
        alsBeheerder ? overzicht([["visibility", "organisatie"]]) : Promise.resolve([]),
      ]);
      const perId = new Map<string, OefeningKort>();
      for (const lijst of resultaten) {
        for (const ex of lijst) if (ex.verwijderdOp) perId.set(ex.id, ex);
      }
      const blijft: OefeningKort[] = [];
      for (const ex of perId.values()) {
        if (isVerlopen(ex.verwijderdOp!)) await wisOefening(ex.id).catch(() => {});
        else blijft.push(ex);
      }
      return blijft.sort((a, b) => b.verwijderdOp!.localeCompare(a.verwijderdOp!));
    },

    /* Mappen */

    async eigenMappen(eigenaar) {
      if (!eigenaar?.id) return [];
      const lijst = await mappen([["creatorId", eigenaar.id]]);
      // Een organisatiemap die deze beheerder aanmaakte, is niet persoonlijk.
      return nieuwsteEerst(lijst.filter((m) => !m.organisatie));
    },

    async organisatieMappen() {
      const lijst = await mappen([["organisatie", true]]);
      return lijst.sort((a, b) => a.title.localeCompare(b.title, "nl"));
    },

    async map(id) {
      const data = await db.lees<Lesmap>(`${MAPPEN}/${id}`);
      return data ? alsMap({ id, data }) : null;
    },

    async maakMap(map) {
      await db.schrijf(
        { soort: "zet", pad: `${MAPPEN}/${map.id}`, data: map },
        {
          soort: "zet",
          pad: codePad(map.shareCode),
          data: {
            soort: "map",
            doelId: map.id,
            creatorId: map.creatorId ?? null,
            // Zo kan een andere beheerder de code mee opruimen als de map verdwijnt.
            organisatie: map.organisatie === true,
          },
        }
      );
    },

    async wijzigMap(id, wijziging) {
      await db.schrijf({ soort: "wijzig", pad: `${MAPPEN}/${id}`, data: wijziging });
    },

    async verplaatsMap(id, bovenMapId) {
      // Bovenaan = geen bovenMapId: het veld verdwijnt, het wordt niet null.
      await db.schrijf(
        bovenMapId
          ? { soort: "wijzig", pad: `${MAPPEN}/${id}`, data: { bovenMapId } }
          : { soort: "wijzig", pad: `${MAPPEN}/${id}`, weg: ["bovenMapId"] }
      );
    },

    async verwijderMap(id) {
      const pad = `${MAPPEN}/${id}`;
      const map = await db.lees<Lesmap>(pad);
      const acties: Schrijfactie[] = [{ soort: "wis", pad }];
      if (map?.shareCode) acties.push({ soort: "wis", pad: codePad(map.shareCode) });
      if (map && (map.organisatie || map.creatorId)) {
        // De submappen schuiven mee in dezelfde beweging: lukt het verwijderen niet, dan
        // blijven ook zij staan waar ze stonden. De eerste voorwaarde is wat de regels van
        // een lijst vragen: organisatiemappen, of de eigen mappen.
        const kinderen = await db.lijst<Lesmap>(MAPPEN, [
          map.organisatie ? ["organisatie", true] : ["creatorId", map.creatorId!],
          ["bovenMapId", id],
        ]);
        for (const kind of kinderen) {
          acties.push(
            map.bovenMapId
              ? { soort: "wijzig", pad: `${MAPPEN}/${kind.id}`, data: { bovenMapId: map.bovenMapId } }
              : { soort: "wijzig", pad: `${MAPPEN}/${kind.id}`, weg: ["bovenMapId"] }
          );
        }
      }
      await db.schrijf(...acties);
    },

    async verplaatsOefening(oefeningId, vanMapId, naarMapId) {
      // Eraf en erbij in plaats van de hele lijst: een collega die tegelijk iets in dezelfde
      // map zet, overschrijft dit niet en wordt er zelf ook niet door overschreven.
      await db.schrijf(
        { soort: "wijzig", pad: `${MAPPEN}/${vanMapId}`, eraf: { exerciseIds: [oefeningId] } },
        { soort: "wijzig", pad: `${MAPPEN}/${naarMapId}`, erbij: { exerciseIds: [oefeningId] } }
      );
    },

    async viaCode(code): Promise<CodeDoel | null> {
      const data = await db.lees<CodeDocument>(codePad(code));
      return data ? { soort: data.soort, id: data.doelId } : null;
    },

    /* Live in de klas */

    async startSessie(sessie) {
      await inSessie({ soort: "zet", pad: `${SESSIES}/${sessie.code}`, data: sessie });
    },

    async wijzigSessie(code, wijziging) {
      await inSessie({ soort: "wijzig", pad: `${SESSIES}/${code}`, data: wijziging });
    },

    volgSessie(code, bij) {
      // Op een gsm valt live volgen soms stil; de waakhond merkt dat (waakhond.ts).
      return db.volg<LiveSessie>(`${SESSIES}/${code}`, bij, { bewaak: true });
    },

    async eigenSessies(hostId) {
      const lijst = await gegevens<LiveSessie>(SESSIES, [["hostId", hostId]]);
      return lijst.sort((a, b) => b.gestartOp.localeCompare(a.gestartOp));
    },

    async wisSessie(code) {
      const pad = `${SESSIES}/${code}`;
      // Antwoorden kan niemand wissen (één stem blijft één stem); die verdwijnen met hun
      // vervaldatum. De rest ruimt de host zelf op.
      await Promise.all(
        ["spelers", "bord", "tekeningen"].map((deel) => wisAllesAlsHetMag(`${pad}/${deel}`))
      );
      await db.schrijf({ soort: "wis", pad });
    },

    async antwoorden(code) {
      return gegevens<LiveAntwoord>(`${SESSIES}/${code}/antwoorden`);
    },

    volgAntwoorden(code, bij) {
      return db.volgLijst<LiveAntwoord>(`${SESSIES}/${code}/antwoorden`, [], bij);
    },

    async stuurAntwoord(code, antwoord) {
      // Het toestel-id is de documentnaam: een tweede stem van hetzelfde toestel botst
      // op de regel "alleen aanmaken", en dat is precies de bedoeling.
      await inSessie({
        soort: "zet",
        pad: `${SESSIES}/${code}/antwoorden/${antwoord.apparaat}`,
        data: antwoord,
      });
    },

    /* Quizwedstrijd */

    async meldSpeler(code, speler) {
      await inSessie({
        soort: "maak",
        pad: `${SESSIES}/${code}/spelers/${speler.apparaat}`,
        data: speler,
      });
    },

    volgSpeler(code, apparaat, bij) {
      return db.volg<WedstrijdSpeler>(`${SESSIES}/${code}/spelers/${apparaat}`, bij, { bewaak: true });
    },

    volgSpelers(code, bij) {
      return db.volgLijst<WedstrijdSpeler>(`${SESSIES}/${code}/spelers`, [], bij);
    },

    async werkSpelersBij(code, spelers) {
      // Eén beweging voor de hele klas. Firestore telt tot 500 schrijfacties per keer; een
      // klas zit daar ver onder.
      await inSessie(
        ...spelers.map(
          (speler): Schrijfactie => ({
            soort: "zet",
            pad: `${SESSIES}/${code}/spelers/${speler.apparaat}`,
            data: speler,
          })
        )
      );
    },

    async verwijderSpeler(code, apparaat) {
      await inSessie({ soort: "wis", pad: `${SESSIES}/${code}/spelers/${apparaat}` });
    },

    async stuurWedstrijdAntwoord(code, antwoord) {
      // Toestel en vraag vormen samen de documentnaam: een tweede antwoord op dezelfde
      // vraag botst op de regel "alleen aanmaken".
      await inSessie({
        soort: "maak",
        pad: `${SESSIES}/${code}/quizantwoorden/${antwoord.apparaat}_${antwoord.vraagNr}`,
        data: antwoord,
      });
    },

    volgWedstrijdAntwoorden(code, vraagNr, bij) {
      return db.volgLijst<WedstrijdAntwoord>(
        `${SESSIES}/${code}/quizantwoorden`,
        [["vraagNr", vraagNr]],
        bij
      );
    },

    /* Whiteboard */

    async stuurBordItem(code, item) {
      await inSessie({ soort: "maak", pad: `${SESSIES}/${code}/bord/${item.id}`, data: item });
    },

    volgBord(code, alles, bij, bijFout) {
      // Een cursist mag alleen vragen naar wat zichtbaar is; de regels weigeren de rest.
      return db.volgLijst<BordItem>(
        `${SESSIES}/${code}/bord`,
        alles ? [] : [["status", "zichtbaar"]],
        bij,
        bijFout
      );
    },

    async wijzigBordItem(code, id, wijziging) {
      await inSessie({ soort: "wijzig", pad: `${SESSIES}/${code}/bord/${id}`, data: wijziging });
    },

    async verwijderBordItem(code, id) {
      await inSessie({ soort: "wis", pad: `${SESSIES}/${code}/bord/${id}` });
    },

    /* Teken uit je geheugen */

    async stuurTekening(code, tekening) {
      await inSessie({
        soort: "maak",
        pad: `${SESSIES}/${code}/tekeningen/${tekening.id}`,
        data: tekening,
      });
    },

    volgTekeningen(code, bij, bijFout) {
      return db.volgLijst<Tekening>(`${SESSIES}/${code}/tekeningen`, [], bij, bijFout);
    },

    async verwijderTekening(code, id) {
      await inSessie({ soort: "wis", pad: `${SESSIES}/${code}/tekeningen/${id}` });
    },

    /* Exit tickets */

    async stuurInzending(oefeningId, antwoorden) {
      await db.schrijf({
        soort: "zet",
        pad: `${OEFENINGEN}/${oefeningId}/inzendingen/${db.nieuwId()}`,
        data: { antwoorden, op: new Date().toISOString() },
      });
    },

    async inzendingen(oefeningId) {
      const lijst = await db.lijst<Omit<Inzending, "id">>(`${OEFENINGEN}/${oefeningId}/inzendingen`);
      return lijst
        .map(({ id, data }): Inzending => ({ id, ...data }))
        .sort((a, b) => b.op.localeCompare(a.op));
    },

    async wisInzendingen(oefeningId) {
      await wisAlles(`${OEFENINGEN}/${oefeningId}/inzendingen`);
    },

    /* Schrijfopdracht */

    async bewaarSchrijfwerk(oefeningId, werk) {
      const { id, ...data } = werk;
      // Elke keer dat de cursist bewaart, schuift de vervaldatum op: het werk verdwijnt een
      // half jaar nadat er het laatst aan geschreven werd.
      await db.schrijf({
        soort: "zet",
        pad: `${OEFENINGEN}/${oefeningId}/schrijfwerk/${id}`,
        data,
        vervaltNa: SCHRIJFWERK_BEWAARDAGEN,
      });
    },

    async schrijfwerk(oefeningId) {
      const lijst = await db.lijst<Omit<Schrijfwerk, "id">>(`${OEFENINGEN}/${oefeningId}/schrijfwerk`);
      return lijst
        .map(({ id, data }): Schrijfwerk => ({ ...data, id }))
        .sort((a, b) => b.bewaardOp.localeCompare(a.bewaardOp));
    },

    async verwijderSchrijfwerk(oefeningId, id) {
      await db.schrijf({ soort: "wis", pad: `${OEFENINGEN}/${oefeningId}/schrijfwerk/${id}` });
    },

    async wisSchrijfwerk(oefeningId) {
      await wisAlles(`${OEFENINGEN}/${oefeningId}/schrijfwerk`);
    },

    /* Quizresultaten */

    async stuurQuizresultaat(oefeningId, foutVragen, aantalVragen) {
      await db.schrijf({
        soort: "zet",
        pad: `${OEFENINGEN}/${oefeningId}/resultaten/${db.nieuwId()}`,
        data: { foutVragen, aantalVragen, op: new Date().toISOString() },
      });
    },

    async quizresultaten(oefeningId) {
      const lijst = await db.lijst<Omit<Quizresultaat, "id">>(`${OEFENINGEN}/${oefeningId}/resultaten`);
      return lijst
        .map(({ id, data }): Quizresultaat => ({ id, ...data }))
        .sort((a, b) => b.op.localeCompare(a.op));
    },

    async wisQuizresultaten(oefeningId) {
      await wisAlles(`${OEFENINGEN}/${oefeningId}/resultaten`);
    },

    /* Beheerders */

    beheerders: () => adressen(BEHEERDERS),
    voegBeheerderToe: (adres, door) => voegAdresToe(BEHEERDERS, adres, door),
    verwijderBeheerder: (adres) => verwijderAdres(BEHEERDERS, adres),

    /* Testers */

    testers: () => adressen(TESTERS),
    voegTesterToe: (adres, door) => voegAdresToe(TESTERS, adres, door),
    verwijderTester: (adres) => verwijderAdres(TESTERS, adres),

    /* Vakgroepen */

    vakgroepen,

    async maakVakgroep(groep) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- het id is de documentnaam
      const { id, ...data } = groep;
      await db.schrijf({ soort: "maak", pad: `${VAKGROEPEN}/${groep.id}`, data });
    },

    async wijzigVakgroep(id, wijziging) {
      await db.schrijf({ soort: "wijzig", pad: `${VAKGROEPEN}/${id}`, data: wijziging });
    },

    async verlaatVakgroep(id, adres) {
      await db.schrijf({
        soort: "wijzig",
        pad: `${VAKGROEPEN}/${id}`,
        eraf: { leden: [adres.trim().toLowerCase()] },
      });
    },

    async verwijderVakgroep(id) {
      await db.schrijf({ soort: "wis", pad: `${VAKGROEPEN}/${id}` });
    },

    /* Eigen instellingen van een leraar */

    volgEigen<T>(gebruikerId: string, naam: string, bij: (data: (T & { bijgewerkt: string }) | null) => void) {
      return db.volg<T & { bijgewerkt: string }>(`${LERAREN}/${gebruikerId}/bewaard/${naam}`, bij);
    },

    async bewaarEigen(gebruikerId, naam, data) {
      await db.schrijf({ soort: "zet", pad: `${LERAREN}/${gebruikerId}/bewaard/${naam}`, data });
    },

    /* Gespreid herhalen */

    async herhalingen(gebruikerId) {
      return gegevens<Herhaling>(`${HERHALINGEN}/${gebruikerId}/items`);
    },

    async bewaarHerhaling(gebruikerId, herhaling) {
      await db.schrijf({
        soort: "zet",
        pad: `${HERHALINGEN}/${gebruikerId}/items/${herhaling.id}`,
        data: herhaling,
      });
    },

    async bewaarHerhalingen(gebruikerId, herhalingen) {
      for (let i = 0; i < herhalingen.length; i += PER_KEER) {
        await db.schrijf(
          ...herhalingen.slice(i, i + PER_KEER).map(
            (herhaling): Schrijfactie => ({
              soort: "zet",
              pad: `${HERHALINGEN}/${gebruikerId}/items/${herhaling.id}`,
              data: herhaling,
            })
          )
        );
      }
    },

    /* Woordrace */

    async raceVoortgang(gebruikerId, oefeningId) {
      const ruw = await db.lees<Partial<RaceVoortgang>>(`${RACEVOORTGANG}/${gebruikerId}/items/${oefeningId}`);
      if (!ruw) return null;
      return {
        ...(typeof ruw.piloot === "string" && ruw.piloot ? { piloot: ruw.piloot } : {}),
        stand: ruw.stand && typeof ruw.stand === "object" ? ruw.stand : {},
      };
    },

    async bewaarRaceVoortgang(gebruikerId, oefeningId, voortgang) {
      await db.schrijf({
        soort: "zet",
        pad: `${RACEVOORTGANG}/${gebruikerId}/items/${oefeningId}`,
        data: {
          oefeningId,
          ...(voortgang.piloot ? { piloot: voortgang.piloot } : {}),
          stand: voortgang.stand,
          bijgewerkt: new Date().toISOString(),
        },
      });
    },

    /* Mijn oefeningen */

    async plank(gebruikerId) {
      const lijst = await db.lijst<Omit<PlankItem, "id">>(`${CURSISTEN}/${gebruikerId}/plank`);
      return lijst
        .map(({ id, data }): PlankItem => ({ ...data, id }))
        .sort((a, b) => b.laatstGeopend.localeCompare(a.laatstGeopend));
    },

    async meldGeopend(gebruikerId, oefening) {
      const pad = `${CURSISTEN}/${gebruikerId}/plank/${oefening.id}`;
      const bestaand = await db.lees<Omit<PlankItem, "id">>(pad);
      const nu = new Date().toISOString();
      await db.schrijf({
        soort: "zet",
        pad,
        data: {
          titel: oefening.title.slice(0, 200),
          type: oefening.type,
          toegevoegdOp: bestaand?.toegevoegdOp ?? nu,
          laatstGeopend: nu,
          keren: (bestaand?.keren ?? 0) + 1,
        },
      });
    },

    async haalVanPlank(gebruikerId, oefeningId) {
      await db.schrijf({ soort: "wis", pad: `${CURSISTEN}/${gebruikerId}/plank/${oefeningId}` });
    },

    async gevolgdeMappen(gebruikerId) {
      const lijst = await db.lijst<Omit<GevolgdeMap, "id">>(`${CURSISTEN}/${gebruikerId}/gevolgd`);
      return lijst
        .map(({ id, data }): GevolgdeMap => ({ ...data, id }))
        .sort((a, b) => a.titel.localeCompare(b.titel, "nl"));
    },

    async volgMap(gebruikerId, map) {
      await db.schrijf({
        soort: "zet",
        pad: `${CURSISTEN}/${gebruikerId}/gevolgd/${map.id}`,
        data: { titel: map.title.slice(0, 200), sinds: new Date().toISOString() },
      });
    },

    async ontvolgMap(gebruikerId, mapId) {
      await db.schrijf({ soort: "wis", pad: `${CURSISTEN}/${gebruikerId}/gevolgd/${mapId}` });
    },

    /* Eigen lijsten */

    async eigenLijsten(gebruikerId) {
      const lijst = await db.lijst<Omit<EigenLijst, "id">>(`${CURSISTEN}/${gebruikerId}/lijsten`);
      return lijst
        .map(({ id, data }): EigenLijst => ({ ...data, id }))
        .sort((a, b) => b.bijgewerktOp.localeCompare(a.bijgewerktOp));
    },

    async eigenLijst(gebruikerId, id) {
      const data = await db.lees<Omit<EigenLijst, "id">>(`${CURSISTEN}/${gebruikerId}/lijsten/${id}`);
      return data ? { ...data, id } : null;
    },

    async bewaarEigenLijst(gebruikerId, lijst) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- het id is de documentnaam
      const { id, ...data } = lijst;
      await db.schrijf({ soort: "zet", pad: `${CURSISTEN}/${gebruikerId}/lijsten/${lijst.id}`, data });
    },

    async wisEigenLijst(gebruikerId, id) {
      // Kaarten van een lijst die weg is, hoeven niet meer terug te komen bij het herhalen.
      const herhalingen = await gegevens<Herhaling>(`${HERHALINGEN}/${gebruikerId}/items`).catch(() => []);
      const acties: Schrijfactie[] = herhalingen
        .filter((h) => h.oefeningId === id)
        .slice(0, PER_KEER - 1)
        .map((h) => ({ soort: "wis", pad: `${HERHALINGEN}/${gebruikerId}/items/${h.id}` }));
      await db.schrijf({ soort: "wis", pad: `${CURSISTEN}/${gebruikerId}/lijsten/${id}` }, ...acties);
    },
  };
}
