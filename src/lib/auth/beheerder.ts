"use client";

import { doc, getDoc } from "firebase/firestore";
import { getDb } from "@/lib/firebase/client";

/**
 * Een beheerder stelt de installatie in (Beheer) en ordent gedeeld materiaal in
 * organisatiemappen.
 *
 * Wie beheerder is, staat in Firestore: één document beheerders/{e-mailadres in kleine
 * letters} per persoon. Een beheerder houdt die lijst bij in Beheer > Beheerders. De
 * regels steunen op datzelfde document, dus deze controle bepaalt alleen wat de app toont.
 */
export async function isBeheerderAccount(email: string): Promise<boolean> {
  return staatIn("beheerders", email);
}

/**
 * Een tester ziet ook de werkvormen en functies die een beheerder uitzette maar voor testers
 * open liet. Zelfde opzet: één document testers/{e-mailadres}, bijgehouden in Beheer > Testers.
 */
export async function isTesterAccount(email: string): Promise<boolean> {
  return staatIn("testers", email);
}

async function staatIn(lijst: "beheerders" | "testers", email: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(getDb(), lijst, email.trim().toLowerCase()));
    return snap.exists();
  } catch {
    // Geen verbinding of geen leesrecht: gewoon leraar, niets gaat verloren.
    return false;
  }
}
