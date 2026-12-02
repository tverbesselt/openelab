// Vult het overzicht aan: voor elke oefening een regel zonder inhoud in overzicht/{id}.
// De lijsten van leraren (bibliotheek, start, mappen) lezen dat overzicht in plaats van de
// volledige oefeningen. Nodig één keer, voor materiaal van vóór het overzicht bestond;
// daarna schrijft de app de regel zelf mee bij elke wijziging.
//
//   FIREBASE_PROJECT_ID=mijn-project node scripts/overzicht/aanvullen.mjs            toont wat er zou gebeuren (droog)
//   FIREBASE_PROJECT_ID=mijn-project node scripts/overzicht/aanvullen.mjs --schrijf  schrijft de regels weg
//   ... --emulator                                  naar de lokale Firestore-emulator
//
// Mag opnieuw draaien: een regel die al klopt, blijft staan. Regels zonder oefening worden
// gemeld en met --schrijf gewist. De oefeningen zelf raakt dit script niet aan.
// Werkt met de Admin SDK (application default credentials of GOOGLE_APPLICATION_CREDENTIALS).

import path from "node:path";
import { createJiti } from "jiti";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const schrijf = args.includes("--schrijf");
const emulator = args.includes("--emulator");

const PROJECT = emulator
  ? "demo-open-elab"
  : process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const DATABANK = emulator
  ? "(default)"
  : process.env.FIRESTORE_DATABASE || process.env.NEXT_PUBLIC_FIRESTORE_DATABASE || "(default)";

if (!PROJECT) {
  console.error("Stel FIREBASE_PROJECT_ID in, bv.: FIREBASE_PROJECT_ID=mijn-project node scripts/overzicht/aanvullen.mjs");
  process.exit(1);
}

if (emulator) process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8089";
initializeApp({ credential: applicationDefault(), projectId: PROJECT });
const db = DATABANK === "(default)" ? getFirestore() : getFirestore(DATABANK);

// Dezelfde functie als de app gebruikt, zodat de regels hier en daar gelijk zijn.
const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve("src") }, jsx: true });
const { kortVan } = await jiti.import("@/lib/oefeningKort");

/** Zonder lege velden, zoals de app ze wegschrijft. */
const schoon = (waarde) => JSON.parse(JSON.stringify(waarde));

console.log(`Project ${PROJECT}, databank ${DATABANK}${schrijf ? "" : " · DROOG (niets wordt geschreven)"}`);

const [oefeningen, overzicht] = await Promise.all([db.collection("oefeningen").get(), db.collection("overzicht").get()]);
const bestaand = new Map(overzicht.docs.map((d) => [d.id, d.data()]));

const teZetten = [];
let gelijk = 0;
let bytesVol = 0;
let bytesKort = 0;
for (const d of oefeningen.docs) {
  const regel = schoon(kortVan({ ...d.data(), id: d.id }));
  bytesVol += JSON.stringify(d.data()).length;
  bytesKort += JSON.stringify(regel).length;
  if (JSON.stringify(bestaand.get(d.id)) === JSON.stringify(regel)) gelijk++;
  else teZetten.push({ id: d.id, regel });
}
const ids = new Set(oefeningen.docs.map((d) => d.id));
const wees = overzicht.docs.filter((d) => !ids.has(d.id)).map((d) => d.id);

console.log(`${oefeningen.size} oefeningen · ${gelijk} regels kloppen al · ${teZetten.length} te zetten · ${wees.length} regels zonder oefening`);
console.log(`Omvang: ${(bytesVol / 1024).toFixed(0)} kB volledig, ${(bytesKort / 1024).toFixed(0)} kB als overzicht`);
for (const { id, regel } of teZetten.slice(0, 5)) console.log(`  bv. ${id}: ${regel.type}, ${regel.aantal} items, "${regel.title}"`);

if (schrijf) {
  let batch = db.batch();
  let inBatch = 0;
  const stuur = async (actie) => {
    actie(batch);
    if (++inBatch === 400) {
      await batch.commit();
      batch = db.batch();
      inBatch = 0;
    }
  };
  for (const { id, regel } of teZetten) await stuur((b) => b.set(db.doc(`overzicht/${id}`), regel));
  for (const id of wees) await stuur((b) => b.delete(db.doc(`overzicht/${id}`)));
  await batch.commit();
  console.log(`Geschreven: ${teZetten.length} regels gezet, ${wees.length} gewist.`);
}
