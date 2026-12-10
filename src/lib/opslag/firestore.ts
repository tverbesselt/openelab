import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type Query,
} from "firebase/firestore";
import { zonderVerval, type Databank, type Document, type Schrijfactie, type Waar } from "./databank";
import { browserOmgeving, startWaakhond } from "./waakhond";

/*
 * De databank op Firestore. Dit bestand kent geen verzamelingen en geen oefeningen: het
 * vertaalt alleen paden en schrijfacties naar Firestore. Wie wat mag, staat in
 * firestore.rules.
 */

/** Firestore weigert undefined; dit gooit lege velden weg zonder de rest te raken. */
function schoon<T>(waarde: T): T {
  return JSON.parse(JSON.stringify(waarde)) as T;
}

const DAG = 24 * 60 * 60 * 1000;

/**
 * De gegevens van een nieuw of vervangen document. Met `vervaltNa` krijgt het een echte
 * tijdstempel in `vervalt`: alleen daarop werkt het vervalbeleid van Firestore.
 */
function inhoud(actie: Extract<Schrijfactie, { soort: "zet" | "maak" }>): Record<string, unknown> {
  const data = schoon(actie.data) as Record<string, unknown>;
  if (actie.vervaltNa) data.vervalt = Timestamp.fromMillis(Date.now() + actie.vervaltNa * DAG);
  return data;
}

/** De velden van een wijziging, met de bewerkingen die Firestore zelf uitvoert. */
function wijziging(actie: Extract<Schrijfactie, { soort: "wijzig" }>): Record<string, unknown> {
  const velden: Record<string, unknown> = { ...schoon(actie.data ?? {}) };
  for (const veld of actie.weg ?? []) velden[veld] = deleteField();
  for (const [veld, waarden] of Object.entries(actie.erbij ?? {})) velden[veld] = arrayUnion(...waarden);
  for (const [veld, waarden] of Object.entries(actie.eraf ?? {})) velden[veld] = arrayRemove(...waarden);
  return velden;
}

/** Losse lezing van één document, buiten de live verbinding om (zie waakhond.ts). */
export type LosLezen = <T>(pad: string) => Promise<T | null>;

let herverbinden: Promise<void> | null = null;

/**
 * De live verbinding van Firestore dicht- en weer opendoen: wie volgt, krijgt daarna weer
 * wijzigingen. Wat nog weggeschreven moest worden, gaat mee zodra ze terug open is. Volgen
 * er twee documenten tegelijk, dan gebeurt het één keer.
 */
function herverbind(db: Firestore): void {
  herverbinden ??= disableNetwork(db)
    .then(() => enableNetwork(db))
    .catch(() => enableNetwork(db))
    .catch(() => {})
    .finally(() => {
      herverbinden = null;
    });
}

/**
 * `haalDb` geeft de Firestore-instantie pas als ze nodig is: bij het laden van de app is
 * Firebase nog niet opgestart, en de tests geven hun eigen instantie mee. Met `losLezen`
 * kan een waakhond het live volgen bewaken; zonder volgt alles gewoon live.
 */
export function maakFirestoreDatabank(haalDb: () => Firestore, losLezen?: LosLezen): Databank {
  const ref = (pad: string): DocumentReference => doc(haalDb(), pad);
  const vraag = (verzameling: string, waar: Waar[] = []): Query => {
    const basis = collection(haalDb(), verzameling);
    return waar.length === 0
      ? basis
      : query(basis, ...waar.map(([veld, waarde, hoe]) => where(veld, hoe === "bevat" ? "array-contains" : "==", waarde)));
  };

  return {
    async lees<T>(pad: string) {
      const snap = await getDoc(ref(pad));
      return snap.exists() ? zonderVerval(snap.data() as T) : null;
    },

    async lijst<T>(verzameling: string, waar?: Waar[]) {
      const snap = await getDocs(vraag(verzameling, waar));
      const lijst: Document<T>[] = [];
      snap.forEach((d) => lijst.push({ id: d.id, data: zonderVerval(d.data() as T) }));
      return lijst;
    },

    async schrijf(...acties) {
      if (acties.length === 0) return;

      if (acties.length === 1) {
        const [actie] = acties;
        if (actie.soort === "zet" || actie.soort === "maak") await setDoc(ref(actie.pad), inhoud(actie));
        else if (actie.soort === "wijzig") await updateDoc(ref(actie.pad), wijziging(actie));
        else await deleteDoc(ref(actie.pad));
        return;
      }

      const batch = writeBatch(haalDb());
      for (const actie of acties) {
        if (actie.soort === "zet" || actie.soort === "maak") batch.set(ref(actie.pad), inhoud(actie));
        else if (actie.soort === "wijzig") batch.update(ref(actie.pad), wijziging(actie));
        else batch.delete(ref(actie.pad));
      }
      await batch.commit();
    },

    volg<T>(pad: string, bij: (document: T | null) => void, opties?: { bewaak?: boolean }) {
      if (!opties?.bewaak || !losLezen) {
        return onSnapshot(
          ref(pad),
          (snap) => bij(snap.exists() ? zonderVerval(snap.data() as T) : null),
          () => bij(null)
        );
      }

      // Live volgen, met een waakhond die nagaat of de verbinding niet stilviel.
      const hond = startWaakhond<T>(
        {
          haal: async () => {
            const vers = await losLezen<T>(pad);
            return vers === null ? null : zonderVerval(vers);
          },
          herverbind: () => herverbind(haalDb()),
          geef: bij,
        },
        browserOmgeving()
      );
      const stop = onSnapshot(
        ref(pad),
        (snap) => {
          const document = snap.exists() ? zonderVerval(snap.data() as T) : null;
          if (hond.gezien(document)) bij(document);
        },
        () => {
          if (hond.gezien(null)) bij(null);
        }
      );
      return () => {
        hond.stop();
        stop();
      };
    },

    volgLijst<T>(verzameling: string, waar: Waar[], bij: (documenten: T[]) => void, bijFout?: () => void) {
      return onSnapshot(
        vraag(verzameling, waar),
        (snap) => {
          const lijst: T[] = [];
          snap.forEach((d) => lijst.push(zonderVerval(d.data() as T)));
          bij(lijst);
        },
        (e) => {
          console.error(`Volgen van ${verzameling} mislukt`, e);
          bijFout?.();
        }
      );
    },

    nieuwId() {
      return doc(collection(haalDb(), "_")).id;
    },
  };
}
