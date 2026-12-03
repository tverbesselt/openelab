/*
 * De schrijfassistent: een cursist stelt tijdens een schrijfopdracht een vraag, een
 * taalmodel van OpenAI antwoordt binnen wat de leraar toeliet.
 *
 * Waarom via de server:
 *   - de sleutel van OpenAI mag nooit in de browser staan;
 *   - wat de assistent mag, leest de server zelf uit de oefening. Een cursist kan dus geen
 *     eigen opdracht aan de assistent meesturen;
 *   - de server telt hoe vaak er gevraagd wordt. Cursisten hebben geen account, dus iedereen
 *     met de code kan deze route aanroepen: zonder rem draait de school op voor de kosten.
 *
 * Wat naar OpenAI gaat: de schrijfopdracht, de tekst van de cursist en zijn vragen. Geen
 * naam en geen toestel-id. De server bewaart het gesprek niet: dat doet het schrijfvlak,
 * samen met de tekst (oefeningen/{id}/schrijfwerk).
 */

import { FieldValue } from "firebase-admin/firestore";
import { demomodus, fout } from "@/lib/server/leraar";
import { heeftProject, serverDatabank } from "@/lib/server/databank";
import { sleutelStand } from "@/lib/server/openai";
import { MAX_ANTWOORD, MAX_VRAAG, MAX_VRAGEN, berichtenVoorModel, niveauVan, type Bericht } from "@/lib/schrijfhulp";
import { MAX_TEKST } from "@/lib/schrijven";
import type { Schrijfopdracht } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hoeveel vragen één schrijfopdracht per dag aankan, alle cursisten samen. */
const PER_OPDRACHT_PER_DAG = 1_000;

/*
 * Welk model antwoordt. Het eerste dat OpenAI kent, wint: zo blijft de assistent werken als
 * een model uit dienst gaat. OPENAI_SCHRIJFHULP_MODEL zet er een ander voor.
 */
const MODELLEN = [process.env.OPENAI_SCHRIJFHULP_MODEL, "gpt-6-luna", "gpt-4o-mini"].filter(
  (m): m is string => Boolean(m)
);

/** Ruim genoeg voor een antwoord van 120 woorden; de opdracht aan het model vraagt het kort. */
const MAX_TOKENS = 500;
const WACHT_MS = 30_000;

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
const TOESTEL = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;

const NIET_BESCHIKBAAR = "De assistent is nu niet beschikbaar. Schrijf gerust verder; probeer het straks opnieuw.";

/* ── Wat de leraar en de beheerder toelaten ────────────────────────────── */

type Toegang = { opdracht: Schrijfopdracht } | { fout: Response };

async function opdrachtVan(oefeningId: string): Promise<Toegang> {
  const db = await serverDatabank();
  const [oefening, instellingen] = await Promise.all([
    db.doc(`oefeningen/${oefeningId}`).get(),
    db.doc("instellingen/app").get(),
  ]);

  if (!oefening.exists || oefening.get("type") !== "schrijven" || oefening.get("verwijderdOp")) {
    return { fout: fout(404, "Deze schrijfopdracht bestaat niet meer.") };
  }
  const opdracht = oefening.get("content.schrijfopdracht") as Schrijfopdracht | undefined;
  if (!opdracht || typeof opdracht.opdracht !== "string" || niveauVan(opdracht).id === "geen") {
    return { fout: fout(403, "Bij deze opdracht is er geen assistent.") };
  }

  // Wat de beheerder uitzette, werkt niet.
  const waarde: unknown = instellingen.exists ? instellingen.get("uit") : null;
  const uit: unknown[] = Array.isArray(waarde) ? waarde : [];
  if (["schrijven", "schrijfhulp"].some((f) => uit.includes(f))) {
    return { fout: fout(403, "De assistent staat uit.") };
  }

  return {
    opdracht: {
      opdracht: opdracht.opdracht,
      richtlijnen: typeof opdracht.richtlijnen === "string" ? opdracht.richtlijnen : "",
      minWoorden: typeof opdracht.minWoorden === "number" ? opdracht.minWoorden : 0,
      ai: opdracht.ai,
      aiInstructie: typeof opdracht.aiInstructie === "string" ? opdracht.aiInstructie : "",
    },
  };
}

/* ── Tellen ────────────────────────────────────────────────────────────── */

type Telling = { soort: "ok"; over: number } | { soort: "cursist" } | { soort: "dag" };

/*
 * De teller staat in Firestore (oefeningen/{id}/schrijfhulp), zodat hij een herstart en een
 * tweede serverinstantie overleeft. Alleen de server schrijft er; de regels laten wie de
 * oefening beheert lezen en wissen.
 */
async function telInDatabank(oefeningId: string, toestel: string): Promise<Telling> {
  const db = await serverDatabank();
  const map = db.collection(`oefeningen/${oefeningId}/schrijfhulp`);
  const vandaag = new Date().toISOString().slice(0, 10);
  return db.runTransaction(async (t): Promise<Telling> => {
    const [eigen, dag] = await Promise.all([t.get(map.doc(toestel)), t.get(map.doc("_dag"))]);
    const gevraagd = eigen.exists ? Number(eigen.get("aantal")) || 0 : 0;
    const vandaagGevraagd = dag.exists && dag.get("dag") === vandaag ? Number(dag.get("aantal")) || 0 : 0;
    if (gevraagd >= MAX_VRAGEN) return { soort: "cursist" };
    if (vandaagGevraagd >= PER_OPDRACHT_PER_DAG) return { soort: "dag" };
    t.set(map.doc(toestel), { aantal: gevraagd + 1, laatst: FieldValue.serverTimestamp() });
    t.set(map.doc("_dag"), { dag: vandaag, aantal: vandaagGevraagd + 1 });
    return { soort: "ok", over: MAX_VRAGEN - gevraagd - 1 };
  });
}

/** Noodrem als de server niet in Firestore mag schrijven: per serverinstantie, tot een herstart. */
const inGeheugen = new Map<string, number>();

function telInGeheugen(oefeningId: string, toestel: string): Telling {
  const sleutel = `${oefeningId}/${toestel}`;
  const gevraagd = inGeheugen.get(sleutel) ?? 0;
  if (gevraagd >= MAX_VRAGEN) return { soort: "cursist" };
  if (inGeheugen.size > 50_000) inGeheugen.clear();
  inGeheugen.set(sleutel, gevraagd + 1);
  return { soort: "ok", over: MAX_VRAGEN - gevraagd - 1 };
}

async function telMee(oefeningId: string, toestel: string): Promise<Telling> {
  try {
    return await telInDatabank(oefeningId, toestel);
  } catch (e) {
    console.error("schrijfhulp: de teller in Firestore werkt niet, er wordt in het geheugen geteld", e);
    return telInGeheugen(oefeningId, toestel);
  }
}

/* ── Het taalmodel ─────────────────────────────────────────────────────── */

type Antwoord =
  | { soort: "ok"; tekst: string }
  /** Dit model bestaat niet (meer): probeer het volgende. */
  | { soort: "model" }
  /** Dit model kent de instelling voor nadenken niet: probeer zonder. */
  | { soort: "instelling" }
  | { soort: "tegoed" }
  | { soort: "fout" };

async function vraagModel(sleutel: string, model: string, berichten: Bericht[], zonderNadenken: boolean): Promise<Antwoord> {
  let antwoord: Response;
  try {
    antwoord = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: berichten,
        max_completion_tokens: MAX_TOKENS,
        // Een kort antwoord op een schrijfvraag: het model hoeft er niet lang over na te denken,
        // en nadenken telt mee in de tokens.
        ...(zonderNadenken ? { reasoning_effort: "none" } : {}),
      }),
      signal: AbortSignal.timeout(WACHT_MS),
    });
  } catch {
    return { soort: "fout" };
  }

  if (!antwoord.ok) {
    const details = await antwoord.text().catch(() => "");
    if (details.includes("insufficient_quota")) return { soort: "tegoed" };
    if (antwoord.status === 404 || details.includes("model_not_found")) return { soort: "model" };
    if (antwoord.status === 400 && zonderNadenken && details.includes("reasoning_effort")) return { soort: "instelling" };
    // De details horen in de serverlogs, niet bij de cursist.
    console.error("schrijfhulp: OpenAI gaf", antwoord.status, model, details.slice(0, 500));
    return { soort: "fout" };
  }

  const data = (await antwoord.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
  } | null;
  const tekst = (data?.choices?.[0]?.message?.content ?? "").trim();
  return tekst ? { soort: "ok", tekst: tekst.slice(0, MAX_ANTWOORD) } : { soort: "fout" };
}

async function antwoordVan(sleutel: string, berichten: Bericht[]): Promise<Antwoord> {
  for (const model of MODELLEN) {
    for (const zonderNadenken of [true, false]) {
      const antwoord = await vraagModel(sleutel, model, berichten, zonderNadenken);
      if (antwoord.soort === "instelling") continue;
      if (antwoord.soort === "model") break;
      return antwoord;
    }
  }
  console.error("schrijfhulp: geen van de modellen bestaat", MODELLEN.join(", "));
  return { soort: "fout" };
}

/* ── De route ──────────────────────────────────────────────────────────── */

interface Vraag {
  oefeningId: string;
  toestel: string;
  vraag: string;
  tekst: string;
  eerder: { wie: "c" | "a"; tekst: string }[];
}

function leesVraag(ruw: unknown): Vraag | null {
  const r = (ruw && typeof ruw === "object" ? ruw : {}) as Record<string, unknown>;
  const { oefeningId, toestel, vraag, tekst, eerder } = r;
  if (typeof oefeningId !== "string" || !ID.test(oefeningId)) return null;
  if (typeof toestel !== "string" || !TOESTEL.test(toestel)) return null;
  if (typeof vraag !== "string" || !vraag.trim() || vraag.length > MAX_VRAAG) return null;
  if (typeof tekst !== "string" || tekst.length > MAX_TEKST) return null;
  if (!Array.isArray(eerder) || eerder.length > 200) return null;
  const beurten: Vraag["eerder"] = [];
  for (const b of eerder) {
    const beurt = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
    if ((beurt.wie !== "c" && beurt.wie !== "a") || typeof beurt.tekst !== "string") return null;
    beurten.push({ wie: beurt.wie, tekst: beurt.tekst });
  }
  return { oefeningId, toestel, vraag, tekst, eerder: beurten };
}

export async function POST(request: Request) {
  const invoer = leesVraag(await request.json().catch(() => null));
  if (!invoer) return fout(400, "Je vraag kwam niet goed door. Probeer het opnieuw.");

  // Zonder Firebase is er geen sleutel en geen oefening op de server. De demoversie toont
  // wel hoe de assistent werkt, met een vast antwoord.
  if (demomodus || !heeftProject) {
    return Response.json({
      antwoord:
        "Dit is de demoversie: hier staat straks het antwoord van de assistent. Met een sleutel van OpenAI antwoordt hij op " +
        "je vraag, binnen wat je leraar toeliet.",
      over: MAX_VRAGEN,
    });
  }

  let toegang: Toegang;
  try {
    toegang = await opdrachtVan(invoer.oefeningId);
  } catch (e) {
    console.error("schrijfhulp: kan de oefening niet lezen", e);
    return fout(503, NIET_BESCHIKBAAR);
  }
  if ("fout" in toegang) return toegang.fout;

  const { sleutel } = await sleutelStand();
  if (!sleutel) return fout(503, "De assistent staat nog niet aan. Zeg het tegen je leraar.");

  const telling = await telMee(invoer.oefeningId, invoer.toestel);
  if (telling.soort === "cursist") {
    return fout(429, `Je stelde al ${MAX_VRAGEN} vragen bij deze opdracht. Meer kan niet: schrijf nu zelf verder.`);
  }
  if (telling.soort === "dag") {
    return fout(429, "De assistent kreeg vandaag al heel veel vragen bij deze opdracht. Probeer het morgen opnieuw.");
  }

  const antwoord = await antwoordVan(
    sleutel,
    berichtenVoorModel(toegang.opdracht, invoer.tekst, invoer.eerder, invoer.vraag)
  );
  if (antwoord.soort === "tegoed") {
    return fout(503, "De assistent staat even stil. Zeg het tegen je leraar: het tegoed bij OpenAI is op.");
  }
  if (antwoord.soort !== "ok") return fout(502, NIET_BESCHIKBAAR);

  return Response.json({ antwoord: antwoord.tekst, over: telling.over });
}
