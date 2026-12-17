/*
 * Alleen op de server: een score in het cijferboek van Moodle zetten (LTI Assignment and
 * Grade Services). Open E-lab vraagt een toegangstoken met zijn eigen sleutel (client
 * credentials, ondertekend met de sleutel uit /api/lti/jwks), leest het vorige cijfer van de
 * cursist en zet het nieuwe als het moet: de eerste poging of een betere.
 *
 * Open E-lab bewaart hierbij niets: wat er al staat, vraagt het telkens aan Moodle.
 */

import { AGS_SCOPE, kolomAdres, type Cijferkolom } from "@/lib/lti/claims";
import { geldigePunten } from "@/lib/punten";
import type { Puntenkeuze } from "@/lib/types";
import { onderteken, willekeurig, type LtiInstellingen } from "@/lib/server/lti";
import { serverDatabank } from "@/lib/server/databank";

export class CijferFout extends Error {}

/** Waar Moodle toegangstokens voor zijn diensten uitgeeft. */
export function tokenUrl(inst: LtiInstellingen): string {
  return `${inst.moodle}/mod/lti/token.php`;
}

let toegangCache: { sleutel: string; token: string; tot: number } | null = null;

/** Een toegangstoken van Moodle voor scores en resultaten. Hergebruikt tot vlak voor het vervalt. */
export async function toegang(inst: LtiInstellingen): Promise<string> {
  const sleutel = `${inst.moodle}|${inst.clientId}`;
  if (toegangCache?.sleutel === sleutel && toegangCache.tot > Date.now()) return toegangCache.token;

  const url = tokenUrl(inst);
  const bewijs = await onderteken(
    inst,
    { sub: inst.clientId, jti: willekeurig() },
    { doelgroep: url, geldig: "5m", uitgever: inst.clientId }
  );
  const antwoord = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: bewijs,
      scope: `${AGS_SCOPE.score} ${AGS_SCOPE.resultaat}`,
    }),
    cache: "no-store",
  });
  const data = (await antwoord.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!antwoord.ok || !data.access_token) {
    throw new CijferFout(`Moodle gaf geen toegang tot het cijferboek (${data.error ?? antwoord.status}).`);
  }
  const seconden = typeof data.expires_in === "number" ? data.expires_in : 3600;
  toegangCache = { sleutel, token: data.access_token, tot: Date.now() + Math.max(seconden - 60, 30) * 1000 };
  return data.access_token;
}

/**
 * Het deel (0 tot 1) dat de cursist al heeft in deze kolom, of null als er nog niets staat.
 */
export async function vorigCijfer(kolom: Cijferkolom, token: string): Promise<number | null> {
  const antwoord = await fetch(kolomAdres(kolom.lineitem, "results", kolom.gebruiker), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.ims.lis.v2.resultcontainer+json",
    },
    cache: "no-store",
  });
  if (!antwoord.ok) throw new CijferFout(`Het cijferboek van Moodle kon niet gelezen worden (${antwoord.status}).`);
  const lijst = (await antwoord.json().catch(() => [])) as {
    userId?: string;
    resultScore?: number;
    resultMaximum?: number;
  }[];
  const eigen = (Array.isArray(lijst) ? lijst : []).find(
    (r) => (r.userId === undefined || r.userId === kolom.gebruiker) && typeof r.resultScore === "number"
  );
  if (!eigen || typeof eigen.resultScore !== "number") return null;
  const max = typeof eigen.resultMaximum === "number" && eigen.resultMaximum > 0 ? eigen.resultMaximum : 1;
  return eigen.resultScore / max;
}

/** Zet de score in de kolom. Moodle rekent zelf om naar het maximum van zijn kolom. */
export async function zetScore(
  kolom: Cijferkolom,
  token: string,
  score: { juist: number; totaal: number }
): Promise<void> {
  const antwoord = await fetch(kolomAdres(kolom.lineitem, "scores"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/vnd.ims.lis.v1.score+json",
    },
    body: JSON.stringify({
      userId: kolom.gebruiker,
      scoreGiven: score.juist,
      scoreMaximum: score.totaal,
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
      timestamp: new Date().toISOString(),
    }),
    cache: "no-store",
  });
  if (!antwoord.ok) throw new CijferFout(`Moodle nam de score niet aan (${antwoord.status}).`);
}

/** De titel en de puntenkeuze van een oefening die bestaat en niet in de prullenbak zit. */
export async function oefeningMetPunten(
  id: string
): Promise<{ titel: string; punten: Puntenkeuze | null } | null> {
  const db = await serverDatabank();
  const snap = await db.collection("oefeningen").doc(id).get();
  if (!snap.exists) return null;
  const data = snap.data() as {
    title?: string;
    verwijderdOp?: string;
    didacticConfig?: { punten?: unknown };
  };
  if (data.verwijderdOp) return null;
  return {
    titel: data.title?.trim() || "Oefening uit Open E-lab",
    punten: geldigePunten(data.didacticConfig?.punten),
  };
}
