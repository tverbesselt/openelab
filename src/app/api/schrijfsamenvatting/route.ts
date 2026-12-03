/*
 * Samenvatting van schrijfwerk voor de leraar: hoe één cursist te werk ging, of hoe de hele
 * klas werkte. Een taalmodel van OpenAI beschrijft wat de cijfers, de momenten en het
 * gesprek met de assistent laten zien.
 *
 * Alleen voor leraren. De leraar stuurt mee wat hij zelf al mag zien (de regels van
 * Firestore bewaken dat); de server voegt de sleutel en de opdracht aan het model toe.
 * Namen gaan niet naar OpenAI: de klas gaat mee als "Cursist 1", "Cursist 2", ... en de
 * browser zet de namen terug. Er wordt niets bewaard.
 */

import { demomodus, fout, leraarVan } from "@/lib/server/leraar";
import { sleutelStand } from "@/lib/server/openai";
import { vraagTaalmodel } from "@/lib/server/taalmodel";
import { MAX_TEKST } from "@/lib/schrijven";
import {
  MAX_BEURTEN_SAMENVATTING,
  MAX_FEITEN,
  berichtenVoorSamenvatting,
  type Samenvatting,
} from "@/lib/schrijfoverzicht";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TOKENS = 600;
const MAX_SAMENVATTING = 4_000;

/* Rem per leraar, per serverinstantie: vangt een knop die in een lus blijft hangen. */
const PER_UUR = 120;
const gebruik = new Map<string, number[]>();

function teVaak(email: string): boolean {
  const nu = Date.now();
  const recent = (gebruik.get(email) ?? []).filter((t) => nu - t < 60 * 60 * 1000);
  if (recent.length >= PER_UUR) {
    gebruik.set(email, recent);
    return true;
  }
  recent.push(nu);
  gebruik.set(email, recent);
  return false;
}

const isTekst = (x: unknown, max: number): x is string => typeof x === "string" && x.length <= max;
const isLijst = (x: unknown, max: number): x is string[] =>
  Array.isArray(x) && x.length <= max && x.every((r) => isTekst(r, 2_000));

function leesVraag(ruw: unknown): Samenvatting | null {
  const r = (ruw && typeof ruw === "object" ? ruw : {}) as Record<string, unknown>;
  if (!isTekst(r.opdracht, 5_000)) return null;

  if (r.soort === "klas") {
    if (!isLijst(r.cursisten, MAX_FEITEN) || r.cursisten.length === 0) return null;
    if (!isLijst(r.vragen, 2_000)) return null;
    return {
      soort: "klas",
      opdracht: r.opdracht,
      cursisten: r.cursisten,
      vragen: r.vragen.slice(0, MAX_BEURTEN_SAMENVATTING),
    };
  }

  if (r.soort === "cursist") {
    if (!isTekst(r.tekst, MAX_TEKST)) return null;
    if (!isLijst(r.feiten, MAX_FEITEN) || !isLijst(r.momenten, 2_000)) return null;
    if (!Array.isArray(r.gesprek) || r.gesprek.length > 500) return null;
    const gesprek: { wie: "c" | "a"; tekst: string }[] = [];
    for (const b of r.gesprek) {
      const beurt = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
      if ((beurt.wie !== "c" && beurt.wie !== "a") || typeof beurt.tekst !== "string") return null;
      gesprek.push({ wie: beurt.wie, tekst: beurt.tekst });
    }
    return {
      soort: "cursist",
      opdracht: r.opdracht,
      tekst: r.tekst,
      feiten: r.feiten,
      momenten: r.momenten.slice(0, MAX_FEITEN),
      gesprek,
    };
  }
  return null;
}

export async function POST(request: Request) {
  let email = "demo";
  if (!demomodus) {
    const wie = await leraarVan(request, {
      zonderAanmelding: "Meld je aan met je schoolaccount om een samenvatting te vragen.",
      geenLeraar: "Een samenvatting is er alleen voor leraren.",
    });
    if (wie instanceof Response) return wie;
    email = wie;
  }

  const vraag = leesVraag(await request.json().catch(() => null));
  if (!vraag) return fout(400, "De gegevens kwamen niet goed door. Probeer het opnieuw.");

  // De demoversie heeft geen sleutel: ze toont wel waar de samenvatting komt.
  if (demomodus) {
    return Response.json({
      samenvatting:
        vraag.soort === "klas"
          ? "Dit is de demoversie: hier staat straks hoe de klas werkte, wat er opvalt bij Cursist 1 en waar je in de volgende les op kan ingaan."
          : "Dit is de demoversie: hier staat straks hoe deze cursist te werk ging, wat er opvalt en twee vragen voor het gesprek.",
    });
  }

  const { sleutel } = await sleutelStand();
  if (!sleutel) return fout(503, "Samenvatten staat nog niet aan: er is geen sleutel voor OpenAI ingesteld.");
  if (teVaak(email)) return fout(429, "Je vroeg het afgelopen uur al veel samenvattingen. Probeer het straks opnieuw.");

  const antwoord = await vraagTaalmodel(sleutel, berichtenVoorSamenvatting(vraag), MAX_TOKENS, "schrijfsamenvatting");
  if (antwoord.soort === "tegoed") {
    return fout(503, "Samenvatten staat even stil: het tegoed bij OpenAI is op. Laat het de beheerder weten.");
  }
  if (antwoord.soort !== "ok") return fout(502, "De samenvatting lukte niet. Probeer het opnieuw.");

  return Response.json({ samenvatting: antwoord.tekst.slice(0, MAX_SAMENVATTING) });
}
