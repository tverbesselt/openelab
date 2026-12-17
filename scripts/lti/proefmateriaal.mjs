// Alleen voor de Firestore-emulator: zet proefmateriaal klaar voor de LTI-proef met Moodle.
//
//   node scripts/lti/proefmateriaal.mjs                      het voorbeeldmateriaal (gedeeld met de school)
//   node scripts/lti/proefmateriaal.mjs --eigenaar <e-mail> [--naam "Voor Achternaam"]
//                                                            plus drie eigen oefeningen en een map
//                                                            voor die leraar (maakt het account in
//                                                            de Auth-emulator aan als het ontbreekt)
//
// Schrijft naar de emulator op 127.0.0.1:8089 (project demo-open-elab), nooit
// naar productie: zonder emulator stopt het script. Zet ook de toegang (Beheer > Toegang) op
// voorbeeld.school, het domein van de proefleraar en -cursist in de proef-Moodle.

import path from "node:path";
import { createJiti } from "jiti";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8089";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
if (!process.env.FIRESTORE_EMULATOR_HOST.startsWith("127.0.0.1") && !process.env.FIRESTORE_EMULATOR_HOST.startsWith("localhost")) {
  throw new Error("Alleen voor de lokale emulator.");
}

const args = process.argv.slice(2);
const eigenaarEmail = args.includes("--eigenaar") ? args[args.indexOf("--eigenaar") + 1]?.toLowerCase() : null;
const naamArg = args.includes("--naam") ? args[args.indexOf("--naam") + 1] : null;

initializeApp({ projectId: "demo-open-elab" });
const db = getFirestore();

const jiti = createJiti(import.meta.url, { alias: { "@": path.resolve("src") }, jsx: true });
const { voorbeeldmateriaal } = await jiti.import("@/lib/mockData");
const { kortVan } = await jiti.import("@/lib/oefeningKort");

const materiaal = await voorbeeldmateriaal();

await db.doc("instellingen/app").set(
  {
    toegang: {
      leraarDomeinen: ["voorbeeld.school"],
      cursistDomeinen: ["voorbeeld.school"],
      cursistPatroon: "s[0-9]+@voorbeeld[.]school",
    },
  },
  { merge: true }
);

if (eigenaarEmail) {
  // Bestaat de leraar nog niet in de emulator, dan maken we hem aan zoals /api/lti/launch dat
  // zou doen: dezelfde e-mail, dus dezelfde uid bij de eerste lancering vanuit Moodle.
  const gebruiker =
    (await getAuth().getUserByEmail(eigenaarEmail).catch(() => null)) ??
    (await getAuth().createUser({ email: eigenaarEmail, emailVerified: true, displayName: naamArg ?? eigenaarEmail }));
  const naam = gebruiker.displayName || eigenaarEmail;
  const bron = Object.values(materiaal.oefeningen).slice(0, 3);
  const ids = [];
  for (const [i, ex] of bron.entries()) {
    const id = `eigen-${i + 1}`;
    const code = `EIGEN${i + 1}`;
    const kopie = {
      ...ex,
      id,
      title: `${ex.title} (eigen)`,
      creatorId: gebruiker.uid,
      creatorName: naam,
      shareCode: code,
      visibility: "prive",
      createdAt: new Date(Date.now() - i * 60_000).toISOString(),
    };
    materiaal.oefeningen[id] = kopie;
    materiaal.overzicht[id] = kortVan(kopie);
    materiaal.codes[code] = { soort: "oefening", doelId: id, creatorId: gebruiker.uid };
    ids.push(id);
  }
  materiaal.mappen["eigen-map"] = {
    id: "eigen-map",
    title: "Mijn LTI-proefmap",
    description: "Drie eigen oefeningen, om als map in Moodle te zetten.",
    exerciseIds: ids,
    creatorId: gebruiker.uid,
    creatorName: naam,
    shareCode: "EIGENMAP",
    createdAt: new Date().toISOString(),
  };
  materiaal.codes.EIGENMAP = { soort: "map", doelId: "eigen-map", creatorId: gebruiker.uid, organisatie: false };
}

let aantal = 0;
for (const [collectie, docs] of Object.entries(materiaal)) {
  const batch = db.batch();
  for (const [id, data] of Object.entries(docs)) {
    batch.set(db.doc(`${collectie}/${id}`), JSON.parse(JSON.stringify(data)));
    aantal++;
  }
  await batch.commit();
}
console.log(`${aantal} documenten in de emulator gezet${eigenaarEmail ? `, met eigen materiaal voor ${eigenaarEmail}` : ""}.`);
process.exit(0);
