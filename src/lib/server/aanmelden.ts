/*
 * Alleen op de server: iemand die uit Moodle komt, aanmelden in Open E-lab zonder
 * Google-venster.
 *
 * Open E-lab herkent mensen aan hun e-mailadres (rol en Firestore-regels). Daarom zoeken we
 * de Firebase-gebruiker met dat adres: wie eerder met Google aanmeldde, krijgt zo dezelfde
 * uid en dus hetzelfde eigen materiaal en dezelfde herhaalplanning. Bestaat hij nog niet,
 * dan maken we hem aan met een geverifieerd adres; de Firestore-regels lezen dat uit het
 * token.
 *
 * Met FIREBASE_SERVICE_ACCOUNT ondertekent die sleutel de custom token. Op App Hosting of
 * Cloud Run doet het serviceaccount van de server dat; dat vraagt de IAM-rol "Service
 * Account Token Creator" op dat account zelf.
 */

import { bepaalRol, weigeringsUitleg, type Rol } from "@/lib/auth/account";
import { normaliseer } from "@/lib/instellingen/types";
import { serverApp, serverDatabank } from "@/lib/server/databank";

async function serverAuth() {
  const { getAuth } = await import("firebase-admin/auth");
  return getAuth(await serverApp());
}

/**
 * De rol van dit adres volgens Beheer > Toegang, of de uitleg waarom het niet binnen mag.
 * Zelfde controle als de app en de Firestore-regels.
 */
export async function rolVoorEmail(email: string): Promise<{ rol: Rol } | { rol: null; uitleg: string }> {
  const db = await serverDatabank();
  const [app, beheerder] = await Promise.all([
    db.doc("instellingen/app").get(),
    db.collection("beheerders").doc(email).get(),
  ]);
  const { toegang } = normaliseer(app.data());
  const rol = bepaalRol(email, toegang, beheerder.exists);
  return rol ? { rol } : { rol: null, uitleg: weigeringsUitleg(email, toegang) };
}

/** De uid voor dit adres; maakt de gebruiker aan als hij nog niet bestaat. */
export async function uidVoorEmail(email: string, naam: string): Promise<string> {
  const auth = await serverAuth();
  try {
    return (await auth.getUserByEmail(email)).uid;
  } catch (e) {
    if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
  }
  try {
    const nieuw = await auth.createUser({ email, emailVerified: true, displayName: naam });
    return nieuw.uid;
  } catch (e) {
    // Tegelijk aangemaakt door een tweede lancering: dan bestaat hij nu wel.
    if ((e as { code?: string }).code === "auth/email-already-exists") {
      return (await auth.getUserByEmail(email)).uid;
    }
    throw e;
  }
}

/** Een custom token waarmee de browser zich aanmeldt (signInWithCustomToken). Eén uur geldig. */
export async function aanmeldToken(uid: string): Promise<string> {
  return (await serverAuth()).createCustomToken(uid);
}

/**
 * Een nonce mag maar één keer dienen: zo kan niemand een onderschept token van Moodle
 * opnieuw insturen. Na een kwartier mag het document weg (TTL-beleid op `vervalt`).
 */
export async function gebruikNonce(nonce: string): Promise<boolean> {
  const db = await serverDatabank();
  const { Timestamp } = await import("firebase-admin/firestore");
  try {
    await db
      .collection("ltiNonces")
      .doc(nonce)
      .create({ vervalt: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000) });
    return true;
  } catch (e) {
    // ALREADY_EXISTS (6): deze nonce werd al gebruikt.
    if ((e as { code?: number }).code === 6) return false;
    throw e;
  }
}

/** De titel van een oefening of map die bestaat en niet in de prullenbak zit, anders null. */
export async function titelVan(soort: "oefening" | "map", id: string): Promise<string | null> {
  const db = await serverDatabank();
  const snap = await db.collection(soort === "map" ? "mappen" : "oefeningen").doc(id).get();
  if (!snap.exists) return null;
  const data = snap.data() as { title?: string; verwijderdOp?: string };
  if (data.verwijderdOp) return null;
  return data.title?.trim() || (soort === "map" ? "Map uit Open E-lab" : "Oefening uit Open E-lab");
}
