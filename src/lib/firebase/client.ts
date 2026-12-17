"use client";

// Firebase-clientconfiguratie (Google-login). Zonder ingevulde omgevingsvariabelen blijft
// firebaseConfigured false en draait Open E-lab in demomodus — handig lokaal en in CI.

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCustomToken,
  signOut,
  type Auth,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId);

let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;

export function getFirebaseAuth(): Auth {
  if (!firebaseConfigured) throw new Error("Firebase is niet geconfigureerd.");
  const app: FirebaseApp = getApps().length ? getApp() : initializeApp(config);
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
    // Alleen voor de rooktests: aanmelden tegen de Auth-emulator, met verzonnen accounts.
    const emulator = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
    if (emulator) {
      connectAuthEmulator(cachedAuth, `http://${emulator}`, { disableWarnings: true });
      // De rooktests melden aan met een token van de emulator, zonder het Google-venster.
      // Bestaat alleen als de emulator ingesteld is, dus nooit in productie.
      const auth = cachedAuth;
      (
        window as unknown as { __openElabTestAanmelden?: (token: string) => Promise<unknown> }
      ).__openElabTestAanmelden = (token: string) => signInWithCustomToken(auth, token);
    }
  }
  return cachedAuth;
}

/** Firestore van hetzelfde project; de regels staan in firestore.rules. */
export function getDb(): Firestore {
  if (!firebaseConfigured) throw new Error("Firebase is niet geconfigureerd.");
  const app: FirebaseApp = getApps().length ? getApp() : initializeApp(config);
  if (!cachedDb) {
    // Optioneel: een eigen databank binnen een gedeeld project. Leeg = standaarddatabank.
    const databank = process.env.NEXT_PUBLIC_FIRESTORE_DATABASE;
    cachedDb = databank ? getFirestore(app, databank) : getFirestore(app);
    // Lokaal testen tegen de emulator, zonder de productiedata te raken.
    const emulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR;
    if (emulator) {
      const [host, poort] = emulator.split(":");
      connectFirestoreEmulator(cachedDb, host, Number(poort) || 8080);
    }
  }
  return cachedDb;
}

let losseDb: Promise<import("firebase/firestore/lite").Firestore> | null = null;

/**
 * Lees één document met een gewone aanvraag (Firestore Lite), niet over de live verbinding.
 * Zo merkt een gsm dat het live volgen stilviel (lib/opslag/waakhond.ts). Lite wordt pas
 * geladen als het nodig is.
 */
export async function leesLos<T>(pad: string): Promise<T | null> {
  if (!firebaseConfigured) throw new Error("Firebase is niet geconfigureerd.");
  losseDb ??= import("firebase/firestore/lite").then(({ getFirestore, connectFirestoreEmulator }) => {
    const app: FirebaseApp = getApps().length ? getApp() : initializeApp(config);
    const databank = process.env.NEXT_PUBLIC_FIRESTORE_DATABASE;
    const db = databank ? getFirestore(app, databank) : getFirestore(app);
    const emulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR;
    if (emulator) {
      const [host, poort] = emulator.split(":");
      connectFirestoreEmulator(db, host, Number(poort) || 8080);
    }
    return db;
  });
  const db = await losseDb;
  const { doc, getDoc } = await import("firebase/firestore/lite");
  const snap = await getDoc(doc(db, pad));
  return snap.exists() ? (snap.data() as T) : null;
}

/**
 * Waar foto's en audiofragmenten bij quizvragen staan (regels in storage.rules).
 * Zonder bucket blijft uploaden uit en werkt de app met data-URL's (zoals in demomodus).
 */
export const mediaBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "";

export function getMediaOpslag(): FirebaseStorage {
  if (!firebaseConfigured || !mediaBucket) throw new Error("Firebase Storage is niet geconfigureerd.");
  const app: FirebaseApp = getApps().length ? getApp() : initializeApp(config);
  cachedStorage ??= getStorage(app, `gs://${mediaBucket}`);
  return cachedStorage;
}

function googleProvider(domein?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  // hd beperkt de accountkiezer tot één schooldomein als dat ingesteld is; de echte controle
  // gebeurt in AuthProvider en firestore.rules, want hd is een hint en geen beveiliging.
  provider.setCustomParameters(
    domein ? { hd: domein, prompt: "select_account" } : { prompt: "select_account" }
  );
  return provider;
}

// Codes waarbij de popup onbruikbaar is (geblokkeerd of niet ondersteund, vaak op mobiel).
// Dan vallen we terug op een volledige redirect in plaats van te falen.
const REDIRECT_FALLBACK = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
  "auth/cancelled-popup-request",
  "auth/web-storage-unsupported",
]);

export async function aanmeldenMetGoogle(domein?: string): Promise<void> {
  const auth = getFirebaseAuth();
  const provider = googleProvider(domein);
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    if (REDIRECT_FALLBACK.has(code)) {
      await signInWithRedirect(auth, provider);
      return; // de pagina navigeert weg; het resultaat komt via verwerkRedirectResultaat()
    }
    throw e;
  }
}

/**
 * Aanmelden met een custom token van de server, na een lancering vanuit Moodle (LTI).
 * Geen Google-venster: dat lukt niet betrouwbaar in een iframe.
 */
export async function aanmeldenMetToken(token: string): Promise<void> {
  await signInWithCustomToken(getFirebaseAuth(), token);
}

export async function verwerkRedirectResultaat(): Promise<void> {
  if (!firebaseConfigured) return;
  await getRedirectResult(getFirebaseAuth());
}

export async function afmelden(): Promise<void> {
  if (firebaseConfigured) await signOut(getFirebaseAuth());
}
