// Ruimt live-sessies op van vóór de vervaldatum bestond. Nieuwe sessies dragen een veld
// `vervalt` en verdwijnen vanzelf (vervalbeleid in firestore.indexes.json); oude sessies
// hebben dat veld niet en blijven anders voorgoed staan, met de antwoorden, bijnamen,
// kaartjes en tekeningen van cursisten erbij.
//
//   FIREBASE_PROJECT_ID=mijn-project node scripts/sessies/opruimen.mjs            toont wat er zou gebeuren (droog)
//   FIREBASE_PROJECT_ID=mijn-project node scripts/sessies/opruimen.mjs --schrijf  voert het uit
//   ... --emulator                                  naar de lokale Firestore-emulator
//
// Wat het doet met een sessie zonder vervaldatum:
//   - ouder dan 30 dagen: de sessie en alles eronder wissen;
//   - jonger: een vervaldatum zetten (start + 30 dagen), ook op alles eronder.
// Sessies die al een vervaldatum hebben, blijven onaangeroerd. Mag opnieuw draaien.
// Werkt met de Admin SDK (application default credentials of GOOGLE_APPLICATION_CREDENTIALS).

import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const schrijf = process.argv.includes("--schrijf");
const emulator = process.argv.includes("--emulator");

const PROJECT = emulator
  ? "demo-open-elab"
  : process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const DATABANK = emulator
  ? "(default)"
  : process.env.FIRESTORE_DATABASE || process.env.NEXT_PUBLIC_FIRESTORE_DATABASE || "(default)";

if (!PROJECT) {
  console.error("Stel FIREBASE_PROJECT_ID in, bv.: FIREBASE_PROJECT_ID=mijn-project node scripts/sessies/opruimen.mjs");
  process.exit(1);
}
const BEWAARDAGEN = 30;
const DAG = 24 * 60 * 60 * 1000;
const DELEN = ["antwoorden", "spelers", "quizantwoorden", "bord", "tekeningen"];

if (emulator) process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8089";
initializeApp({ credential: applicationDefault(), projectId: PROJECT });
const db = DATABANK === "(default)" ? getFirestore() : getFirestore(DATABANK);

console.log(`Project ${PROJECT}, databank ${DATABANK}${schrijf ? "" : " · DROOG (niets wordt gewijzigd)"}`);

const sessies = await db.collection("sessies").get();
const nu = Date.now();
let metDatum = 0;
const teWissen = [];
const teMerken = [];
for (const d of sessies.docs) {
  const data = d.data();
  if (data.vervalt) {
    metDatum++;
    continue;
  }
  const gestart = Date.parse(data.gestartOp ?? "");
  // Zonder leesbare startdatum is de sessie oud genoeg om weg te mogen.
  const vervalt = Number.isFinite(gestart) ? gestart + BEWAARDAGEN * DAG : 0;
  if (vervalt <= nu) teWissen.push(d.ref);
  else teMerken.push({ ref: d.ref, vervalt: Timestamp.fromMillis(vervalt) });
}

/** Hoeveel documenten er onder deze sessies staan, per deelverzameling. */
async function telOnder(refs) {
  const telling = Object.fromEntries(DELEN.map((deel) => [deel, 0]));
  for (const ref of refs) {
    for (const deel of DELEN) telling[deel] += (await ref.collection(deel).count().get()).data().count;
  }
  return telling;
}

console.log(`${sessies.size} sessies · ${metDatum} hebben al een vervaldatum`);
console.log(`Te wissen (ouder dan ${BEWAARDAGEN} dagen): ${teWissen.length}`, await telOnder(teWissen));
console.log(`Vervaldatum te zetten (jonger): ${teMerken.length}`, await telOnder(teMerken.map((m) => m.ref)));

if (schrijf) {
  for (const ref of teWissen) await db.recursiveDelete(ref);
  for (const { ref, vervalt } of teMerken) {
    await ref.update({ vervalt });
    for (const deel of DELEN) {
      // Alleen de verwijzingen ophalen: een kaartje of tekening kan bijna 1 MB groot zijn.
      const onder = await ref.collection(deel).select().get();
      for (const kind of onder.docs) await kind.ref.update({ vervalt });
    }
  }
  console.log(`Klaar: ${teWissen.length} sessies gewist, ${teMerken.length} kregen een vervaldatum.`);
}
