import {
  Beheerder,
  Tester,
  BordItem,
  Exercise,
  GevolgdeMap,
  PlankItem,
  Herhaling,
  RaceVoortgang,
  Inzending,
  Lesmap,
  LiveAntwoord,
  LiveSessie,
  OefeningKort,
  Tekening,
  Quizresultaat,
  Vakgroep,
  VorigeVersie,
  Zichtbaarheid,
  WedstrijdAntwoord,
  WedstrijdSpeler,
} from "@/lib/types";
import type { Schrijfwerk } from "@/lib/schrijven";
import type { Eigenaar } from "@/lib/labels";
import type { EigenLijst } from "@/lib/eigenLijsten";

/** Waar een code van zes tekens naartoe leidt. */
export type CodeDoel = { soort: "oefening"; id: string } | { soort: "map"; id: string };

/**
 * Eén contract voor de opslag, twee uitvoeringen:
 *  - Firestore zodra er een Firebase-project ingesteld is (gedeeld over alle toestellen);
 *  - localStorage in demomodus (alles blijft in deze browser).
 * Pagina's praten alleen met dit contract, nooit rechtstreeks met Firestore.
 */
export interface Opslag {
  /* Materiaal */

  /**
   * Het overzicht voor een leraar: wat gedeeld is met de organisatie of met een van zijn
   * vakgroepen, plus het eigen materiaal, zonder de inhoud. Wie niet aangemeld is, krijgt
   * niets.
   */
  zichtbareOefeningen(kijker: Eigenaar | null): Promise<OefeningKort[]>;
  /** Het eigen materiaal met inhoud erbij, voor wie er vragen uit wil halen (opfrissen). */
  eigenOefeningen(eigenaar: Eigenaar | null): Promise<Exercise[]>;
  oefening(id: string): Promise<Exercise | null>;
  /** Nieuw materiaal wegschrijven, elk met zijn eigen code. */
  maakOefeningen(nieuwe: Exercise[]): Promise<void>;
  wijzigOefening(id: string, wijziging: Partial<Exercise>): Promise<void>;
  /**
   * Een aangepaste oefening in de plaats van de oude zetten: zelfde id, zelfde code. Anders
   * dan wijzigOefening verdwijnen velden die de nieuwe versie niet meer heeft, zoals een
   * weggehaalde omslagfoto.
   */
  vervangOefening(oefening: Exercise): Promise<void>;
  /**
   * Zet met wie de oefening gedeeld is. Bij een vakgroep hoort haar id; in de andere
   * gevallen verdwijnt de groep van de oefening.
   */
  deelOefening(id: string, zichtbaarheid: Zichtbaarheid, groepId?: string): Promise<void>;
  /** De versie van vóór de laatste aanpassing, of null als er geen is. */
  vorigeVersie(id: string): Promise<VorigeVersie | null>;
  /** Zet de vorige versie terug. Wat er nu staat, wordt zelf de vorige versie. */
  herstelVorigeVersie(id: string): Promise<Exercise>;
  /**
   * Naar de prullenbak. De oefening verdwijnt uit elke lijst en cursisten kunnen ze niet
   * meer openen, maar ze blijft bewaard, met haar code en haar resultaten.
   */
  verwijderOefening(id: string): Promise<void>;
  /** Uit de prullenbak terug in gebruik, met dezelfde code. */
  herstelOefening(id: string): Promise<void>;
  /** Voorgoed weg: de oefening, haar code, haar vorige versie en wat cursisten instuurden. */
  wisOefening(id: string): Promise<void>;
  /**
   * Wat in de prullenbak zit: het eigen materiaal, en voor een beheerder ook gedeeld
   * materiaal van collega's. Wat er langer dan PRULLENBAK_DAGEN zit, wordt hierbij gewist.
   */
  prullenbak(kijker: Eigenaar | null, alsBeheerder: boolean): Promise<OefeningKort[]>;

  /* Mappen */

  /** Persoonlijke mappen; organisatiemappen zitten er niet bij. */
  eigenMappen(eigenaar: Eigenaar | null): Promise<Lesmap[]>;
  /** De mappen van de school. Alleen voor leraren. */
  organisatieMappen(): Promise<Lesmap[]>;
  map(id: string): Promise<Lesmap | null>;
  maakMap(map: Lesmap): Promise<void>;
  wijzigMap(id: string, wijziging: Partial<Lesmap>): Promise<void>;
  /** Zet de map in een andere map van dezelfde soort. null = het hoogste niveau. */
  verplaatsMap(id: string, bovenMapId: string | null): Promise<void>;
  /**
   * De submappen schuiven in dezelfde beweging een niveau hoger, naar de map waar zij zelf
   * in zat. Zo raakt er nooit een map zoek.
   */
  verwijderMap(id: string): Promise<void>;
  /** Haal een oefening uit de ene map en zet ze in de andere, in één beweging. */
  verplaatsOefening(oefeningId: string, vanMapId: string, naarMapId: string): Promise<void>;

  /** Waar hoort deze code bij? */
  viaCode(code: string): Promise<CodeDoel | null>;

  /* Live in de klas */

  startSessie(sessie: LiveSessie): Promise<void>;
  wijzigSessie(code: string, wijziging: Partial<LiveSessie>): Promise<void>;
  /** Volg één sessie; null zodra ze niet (meer) bestaat. Geeft een stopfunctie terug. */
  volgSessie(code: string, bij: (sessie: LiveSessie | null) => void): () => void;
  /** De eigen sessies van de voorbije weken, nieuwste eerst. */
  eigenSessies(hostId: string): Promise<LiveSessie[]>;
  /** Een sessie en alles wat erin zit meteen weghalen, zonder op de vervaldatum te wachten. */
  wisSessie(code: string): Promise<void>;
  /** Alleen de host: de antwoorden van een sessie in één keer, om ze te bewaren. */
  antwoorden(code: string): Promise<LiveAntwoord[]>;
  /** Alleen de leraar die de sessie host krijgt de antwoorden binnen. */
  volgAntwoorden(code: string, bij: (antwoorden: LiveAntwoord[]) => void): () => void;
  /**
   * Eén antwoord per toestel. Bij een stemming wordt een tweede poging geweigerd; bij de
   * begripsmeter vervangt ze het vorige signaal, want die mag de hele les meebewegen.
   */
  stuurAntwoord(code: string, antwoord: LiveAntwoord): Promise<void>;

  /* Quizwedstrijd: spelers met een bijnaam, één antwoord per vraag en per toestel */

  /** Een toestel doet mee onder een bijnaam. Alleen aanmaken; de punten schrijft het bord. */
  meldSpeler(code: string, speler: WedstrijdSpeler): Promise<void>;
  /** Het toestel volgt zijn eigen stand; null zodra het bord de speler verwijderde. */
  volgSpeler(code: string, apparaat: string, bij: (speler: WedstrijdSpeler | null) => void): () => void;
  /** Alleen de host: alle spelers. */
  volgSpelers(code: string, bij: (spelers: WedstrijdSpeler[]) => void): () => void;
  /** Alleen de host: punten, reeks en plaats in één keer bijwerken. */
  werkSpelersBij(code: string, spelers: WedstrijdSpeler[]): Promise<void>;
  /** Alleen de host: een ongepaste bijnaam weghalen. */
  verwijderSpeler(code: string, apparaat: string): Promise<void>;
  /** Eén antwoord per vraag; een tweede poging wordt geweigerd. */
  stuurWedstrijdAntwoord(code: string, antwoord: WedstrijdAntwoord): Promise<void>;
  /** Alleen de host: de antwoorden op één vraag. */
  volgWedstrijdAntwoorden(
    code: string,
    vraagNr: number,
    bij: (antwoorden: WedstrijdAntwoord[]) => void
  ): () => void;

  /* Whiteboard: kaartjes van leraar en cursisten */

  /** Een kaartje op het bord zetten. Voor cursisten gelden de keuzes van de leraar. */
  stuurBordItem(code: string, item: BordItem): Promise<void>;
  /**
   * Volg het bord. De host krijgt alles, ook wat nog op goedkeuring wacht; een cursist
   * alleen wat zichtbaar is, en alleen als de leraar het bord op de toestellen toont.
   */
  volgBord(code: string, alles: boolean, bij: (items: BordItem[]) => void, bijFout?: () => void): () => void;
  /** Alleen de host: goedkeuren, vastpinnen, naar een andere kolom. */
  wijzigBordItem(code: string, id: string, wijziging: Partial<BordItem>): Promise<void>;
  /** Alleen de host. */
  verwijderBordItem(code: string, id: string): Promise<void>;

  /* Teken uit je geheugen: één tekening per toestel en per opdracht */

  /** Een tekening insturen. Mag ook voor een vorige opdracht, als de leraar al verder ging. */
  stuurTekening(code: string, tekening: Tekening): Promise<void>;
  /** Alleen de host: alle tekeningen van de sessie, live. */
  volgTekeningen(code: string, bij: (tekeningen: Tekening[]) => void, bijFout?: () => void): () => void;
  /** Alleen de host, bijvoorbeeld bij iets ongepasts. */
  verwijderTekening(code: string, id: string): Promise<void>;

  /* Exit tickets */

  stuurInzending(oefeningId: string, antwoorden: string[]): Promise<void>;
  inzendingen(oefeningId: string): Promise<Inzending[]>;
  /** Alle inzendingen wissen, bijvoorbeeld voor een nieuwe groep. */
  wisInzendingen(oefeningId: string): Promise<void>;

  /* Schrijfopdracht: één werk per toestel, met het logboek van hoe het geschreven werd */

  /** Bewaart het werk van dit toestel; een vorige versie wordt vervangen. */
  bewaarSchrijfwerk(oefeningId: string, werk: Schrijfwerk): Promise<void>;
  /** Alleen wie de oefening beheert: alle werken, laatst bewaarde eerst. */
  schrijfwerk(oefeningId: string): Promise<Schrijfwerk[]>;
  /** Het werk van één cursist wissen. */
  verwijderSchrijfwerk(oefeningId: string, id: string): Promise<void>;
  /** Alles wissen, bijvoorbeeld voor een nieuwe groep. */
  wisSchrijfwerk(oefeningId: string): Promise<void>;

  /* Quizresultaten: geaggregeerd en anoniem, alleen voor de maker */

  stuurQuizresultaat(
    oefeningId: string,
    foutVragen: string[],
    aantalVragen: number
  ): Promise<void>;
  quizresultaten(oefeningId: string): Promise<Quizresultaat[]>;
  wisQuizresultaten(oefeningId: string): Promise<void>;

  /* Beheerders: alleen een beheerder leest en wijzigt de lijst */

  beheerders(): Promise<Beheerder[]>;
  voegBeheerderToe(adres: string, door: string): Promise<void>;
  verwijderBeheerder(adres: string): Promise<void>;

  /* Testers: wie ziet wat uit staat maar open is voor testers; een beheerder houdt de lijst bij */

  testers(): Promise<Tester[]>;
  voegTesterToe(adres: string, door: string): Promise<void>;
  verwijderTester(adres: string): Promise<void>;

  /* Vakgroepen: collega's die onder elkaar delen */

  /** De vakgroepen waar dit aanmeldadres in zit. */
  vakgroepen(adres: string): Promise<Vakgroep[]>;
  maakVakgroep(groep: Vakgroep): Promise<void>;
  /** Alleen de maker of een beheerder: de naam of de leden aanpassen. */
  wijzigVakgroep(id: string, wijziging: Partial<Pick<Vakgroep, "naam" | "leden">>): Promise<void>;
  /** Een lid stapt zelf uit de groep. */
  verlaatVakgroep(id: string, adres: string): Promise<void>;
  /** Wat met de groep gedeeld was, blijft bij wie het maakte, maar de leden zien het niet meer. */
  verwijderVakgroep(id: string): Promise<void>;

  /* Eigen instellingen van een leraar: de klaslijst en het digibord, op elk toestel */

  /** Volg wat de leraar bewaarde; null zolang er niets staat. */
  volgEigen<T>(gebruikerId: string, naam: EigenNaam, bij: (data: (T & { bijgewerkt: string }) | null) => void): () => void;
  bewaarEigen<T extends object>(gebruikerId: string, naam: EigenNaam, data: T & { bijgewerkt: string }): Promise<void>;

  /* Gespreid herhalen: van de cursist zelf, voor niemand anders leesbaar */

  herhalingen(gebruikerId: string): Promise<Herhaling[]>;
  bewaarHerhaling(gebruikerId: string, herhaling: Herhaling): Promise<void>;
  /** Meerdere tegelijk, bijvoorbeeld alle vragen van een quiz die net af is. */
  bewaarHerhalingen(gebruikerId: string, herhalingen: Herhaling[]): Promise<void>;

  /* Woordrace: hoe ver een aangemelde cursist staat, op elk toestel hetzelfde */

  /** Null zolang deze persoon de race nog niet reed. */
  raceVoortgang(gebruikerId: string, oefeningId: string): Promise<RaceVoortgang | null>;
  bewaarRaceVoortgang(gebruikerId: string, oefeningId: string, voortgang: RaceVoortgang): Promise<void>;

  /* Mijn oefeningen: wat een cursist opende en de mappen die hij volgt; alleen hij leest dit */

  /** Laatst geopend eerst. */
  plank(gebruikerId: string): Promise<PlankItem[]>;
  /**
   * De cursist opende deze oefening: ze komt op zijn plank, of schuift er naar voren, met
   * een keer meer op de teller.
   */
  meldGeopend(gebruikerId: string, oefening: Pick<Exercise, "id" | "title" | "type">): Promise<void>;
  haalVanPlank(gebruikerId: string, oefeningId: string): Promise<void>;
  gevolgdeMappen(gebruikerId: string): Promise<GevolgdeMap[]>;
  volgMap(gebruikerId: string, map: Pick<Lesmap, "id" | "title">): Promise<void>;
  ontvolgMap(gebruikerId: string, mapId: string): Promise<void>;

  /* Eigen lijsten van een cursist: strikt privé, zonder code */

  /** Laatst aangepast eerst. */
  eigenLijsten(gebruikerId: string): Promise<EigenLijst[]>;
  eigenLijst(gebruikerId: string, id: string): Promise<EigenLijst | null>;
  /** Een nieuwe lijst, of een aangepaste in de plaats van de oude. */
  bewaarEigenLijst(gebruikerId: string, lijst: EigenLijst): Promise<void>;
  /** Voorgoed weg, samen met wat ervan in de herhaalplanning stond. */
  wisEigenLijst(gebruikerId: string, id: string): Promise<void>;
}

/** Wat een leraar voor zichzelf bewaart. */
export type EigenNaam = "klaslijst" | "digibord";
