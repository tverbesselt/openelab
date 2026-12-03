/*
 * Alleen op de server: een taalmodel van OpenAI iets vragen. Gedeeld door de
 * schrijfassistent en de samenvatting voor de leraar.
 */

import type { Bericht } from "@/lib/schrijfhulp";

/*
 * Welk model antwoordt. Het eerste dat OpenAI kent, wint: zo blijft het werken als een
 * model uit dienst gaat. OPENAI_SCHRIJFHULP_MODEL zet er een ander voor.
 */
const MODELLEN = [process.env.OPENAI_SCHRIJFHULP_MODEL, "gpt-6-luna", "gpt-4o-mini"].filter(
  (m): m is string => Boolean(m)
);

const WACHT_MS = 30_000;

export type Antwoord =
  | { soort: "ok"; tekst: string }
  /** Het tegoed bij OpenAI is op. */
  | { soort: "tegoed" }
  | { soort: "fout" };

type Poging =
  | Antwoord
  /** Dit model bestaat niet (meer): probeer het volgende. */
  | { soort: "model" }
  /** Dit model kent de instelling voor nadenken niet: probeer zonder. */
  | { soort: "instelling" };

async function vraagModel(
  sleutel: string,
  model: string,
  berichten: Bericht[],
  maxTokens: number,
  zonderNadenken: boolean,
  wie: string
): Promise<Poging> {
  let antwoord: Response;
  try {
    antwoord = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: berichten,
        max_completion_tokens: maxTokens,
        // Een kort antwoord: het model hoeft er niet lang over na te denken, en nadenken
        // telt mee in de tokens.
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
    // De details horen in de serverlogs, niet bij de gebruiker.
    console.error(`${wie}: OpenAI gaf`, antwoord.status, model, details.slice(0, 500));
    return { soort: "fout" };
  }

  const data = (await antwoord.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
  } | null;
  const tekst = (data?.choices?.[0]?.message?.content ?? "").trim();
  return tekst ? { soort: "ok", tekst } : { soort: "fout" };
}

/**
 * Vraagt het taalmodel om een antwoord. `wie` is de naam van de route, voor de serverlogs.
 */
export async function vraagTaalmodel(sleutel: string, berichten: Bericht[], maxTokens: number, wie: string): Promise<Antwoord> {
  for (const model of MODELLEN) {
    for (const zonderNadenken of [true, false]) {
      const antwoord = await vraagModel(sleutel, model, berichten, maxTokens, zonderNadenken, wie);
      if (antwoord.soort === "instelling") continue;
      if (antwoord.soort === "model") break;
      return antwoord;
    }
  }
  console.error(`${wie}: geen van de modellen bestaat`, MODELLEN.join(", "));
  return { soort: "fout" };
}
