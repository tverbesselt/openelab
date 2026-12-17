// Zet een werkvorm of functie uit of aan in Beheer (instellingen/app), zonder de app.
// Bedoeld voor een nieuwe werkvorm die uit moet staan op het moment dat ze online komt:
// in Beheer verschijnt haar schakelaar pas na de uitrol, en dan staat ze al aan.
//
//   FIREBASE_PROJECT_ID=mijn-project node scripts/beheer/schakelaar.mjs     toont wat er nu uit staat
//   node scripts/beheer/schakelaar.mjs schrijven uit    toont wat er zou veranderen (droog)
//   node scripts/beheer/schakelaar.mjs schrijven uit --schrijf
//   node scripts/beheer/schakelaar.mjs schrijven aan --schrijf
//   node scripts/beheer/schakelaar.mjs schrijven test --schrijf   uit, maar open voor testers
//
// Wie tester is, staat in testers/{e-mail}; die lijst houd je bij in Beheer > Testers.
//
// De tips en de andere schakelaars blijven zoals ze zijn. Mag opnieuw draaien.
// Staat je materiaal in een databank met een naam, zet die dan in FIRESTORE_DATABASE.
// Werkt met de Admin SDK (application default credentials of GOOGLE_APPLICATION_CREDENTIALS).

import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const schrijf = process.argv.includes("--schrijf");
const [functie, stand] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const PROJECT = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const DATABANK = process.env.FIRESTORE_DATABASE || process.env.NEXT_PUBLIC_FIRESTORE_DATABASE || "(default)";

if (!PROJECT) {
  console.error("Stel FIREBASE_PROJECT_ID in, bv.: FIREBASE_PROJECT_ID=mijn-project node scripts/beheer/schakelaar.mjs");
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId: PROJECT });
const db = DATABANK === "(default)" ? getFirestore() : getFirestore(DATABANK);
const ref = db.doc("instellingen/app");

const toon = async (wanneer) => {
  const snap = await ref.get();
  const lijst = (veld) => (snap.exists && Array.isArray(snap.get(veld)) ? snap.get(veld) : []);
  const uit = lijst("uit");
  // Open voor testers is alleen wat ook uit staat; zo leest de app het ook.
  const test = lijst("test").filter((f) => uit.includes(f));
  console.log(
    `${wanneer}: ${snap.exists ? "" : "(nog geen instellingen bewaard) "}uit = ${JSON.stringify(uit)}, open voor testers = ${JSON.stringify(test)}`
  );
  return { bestaat: snap.exists, uit, test };
};

console.log(`Project ${PROJECT}, databank ${DATABANK}${schrijf ? "" : " · DROOG (niets wordt gewijzigd)"}`);
const nu = await toon("Nu");

if (!functie) process.exit(0);
if (!/^[a-z]{2,30}$/.test(functie) || !["uit", "aan", "test"].includes(stand)) {
  console.error("Gebruik: node scripts/beheer/schakelaar.mjs <functie> <uit|aan|test> [--schrijf]");
  process.exit(1);
}

// "test" is uit voor iedereen, behalve voor testers: de functie staat dan in beide lijsten.
const huidig = !nu.uit.includes(functie) ? "aan" : nu.test.includes(functie) ? "test" : "uit";
const naam = (s) => (s === "test" ? "uit, open voor testers" : s);
if (stand === huidig) {
  console.log(`'${functie}' staat al ${naam(stand)}. Niets te doen.`);
  process.exit(0);
}
if (!schrijf) {
  console.log(`Zou '${functie}' ${naam(stand)} zetten (nu: ${naam(huidig)}). Voeg --schrijf toe om het uit te voeren.`);
  process.exit(0);
}

const inUit = stand !== "aan";
const inTest = stand === "test";
if (nu.bestaat) {
  await ref.update({
    uit: inUit ? FieldValue.arrayUnion(functie) : FieldValue.arrayRemove(functie),
    test: inTest ? FieldValue.arrayUnion(functie) : FieldValue.arrayRemove(functie),
  });
} else {
  // Nog niets bewaard in Beheer: de app vult naam, kleur, tips en toegang zelf aan met de
  // standaard (normaliseer in src/lib/instellingen/types.ts).
  await ref.set({ uit: inUit ? [functie] : [], test: inTest ? [functie] : [] });
}
await toon("Na ");
