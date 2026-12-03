/*
 * Alleen op de server: Firestore lezen en schrijven met firebase-admin, voorbij de regels.
 *
 * Op App Hosting of Cloud Run gebruikt de server de standaardidentiteit. Elders (Vercel,
 * Docker, eigen server) kan een serviceaccount-JSON in FIREBASE_SERVICE_ACCOUNT staan.
 * Gebruik dit alleen voor
 * wat de app zelf niet mag: de sleutel van OpenAI lezen, en tellen hoe vaak een cursist de
 * schrijfassistent iets vroeg.
 */

import type { Firestore } from "firebase-admin/firestore";

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
const DATABANK = process.env.NEXT_PUBLIC_FIRESTORE_DATABASE || "(default)";

/** Is er een project waar de server bij kan? Zonder draait de app in demomodus. */
export const heeftProject = Boolean(PROJECT);

export async function serverDatabank(): Promise<Firestore> {
  const { initializeApp, getApps, cert, applicationDefault } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const serviceaccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  const app =
    getApps().find((a) => a.name === "openelab-server") ??
    initializeApp(
      {
        projectId: PROJECT,
        credential: serviceaccount ? cert(JSON.parse(serviceaccount)) : applicationDefault(),
      },
      "openelab-server"
    );
  return DATABANK === "(default)" ? getFirestore(app) : getFirestore(app, DATABANK);
}
