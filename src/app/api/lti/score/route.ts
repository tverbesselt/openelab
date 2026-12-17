import { controleerEigen, ltiInstellingen } from "@/lib/server/lti";
import { aangemeldeVan, fout } from "@/lib/server/leraar";
import { CijferFout, oefeningMetPunten, toegang, vorigCijfer, zetScore } from "@/lib/server/cijfers";
import { moetDoorgeven } from "@/lib/punten";

/*
 * Een cursist maakte een oefening op punten af, in een Moodle-activiteit met een
 * cijferkolom. De oefenpagina stuurt het cijferticket van de lancering en zijn telling
 * (juist van totaal). Open E-lab vraagt bij Moodle wat er al staat en zet de score als het moet:
 * bij de eerste poging alleen als er nog niets staat, bij de beste poging alleen als ze hoger
 * is. Welke poging telt, leest de server uit de oefening, niet uit de browser.
 *
 * Open E-lab bewaart hierbij niets op naam.
 */

export const dynamic = "force-dynamic";

const MAX_ITEMS = 10000;

interface Ticket {
  email: string;
  oefening: string;
  lineitem: string;
  gebruiker: string;
}

export async function POST(request: Request) {
  const inst = ltiInstellingen();
  if (!inst) return fout(503, "De Moodle-koppeling is nog niet ingesteld.");

  const email = await aangemeldeVan(request, "Open de oefening opnieuw vanuit Moodle.");
  if (typeof email !== "string") return email;

  const body = (await request.json().catch(() => null)) as {
    ticket?: unknown;
    juist?: unknown;
    totaal?: unknown;
  } | null;
  const juist = body?.juist;
  const totaal = body?.totaal;
  if (
    typeof body?.ticket !== "string" ||
    !Number.isInteger(juist) ||
    !Number.isInteger(totaal) ||
    (totaal as number) < 1 ||
    (totaal as number) > MAX_ITEMS ||
    (juist as number) < 0 ||
    (juist as number) > (totaal as number)
  ) {
    return fout(400, "De score is onvolledig.");
  }

  let ticket: Ticket;
  try {
    ticket = await controleerEigen<Ticket & Record<string, unknown>>(inst, body.ticket, "lti-cijfer");
  } catch {
    return fout(400, "Je score kon niet naar Moodle: open de activiteit opnieuw vanuit je cursus.");
  }
  if (ticket.email !== email) {
    return fout(403, "Je bent in Open E-lab met een ander account aangemeld dan in Moodle.");
  }

  const oefening = await oefeningMetPunten(ticket.oefening);
  if (!oefening?.punten) {
    return fout(409, "Deze oefening staat niet (meer) op punten. Er ging niets naar Moodle.");
  }

  const score = { juist: juist as number, totaal: totaal as number };
  const kolom = { lineitem: ticket.lineitem, gebruiker: ticket.gebruiker };
  try {
    const token = await toegang(inst);
    const vorige = await vorigCijfer(kolom, token);
    if (!moetDoorgeven(oefening.punten.poging, score, vorige)) {
      // Wat er in Moodle blijft staan, als deel van het maximum: de cursist ziet wat telt.
      return Response.json({ staat: "behouden", vorige }, { headers: { "Cache-Control": "no-store" } });
    }
    await zetScore(kolom, token, score);
    return Response.json({ staat: "doorgegeven" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Score naar Moodle mislukt", e);
    return fout(
      502,
      e instanceof CijferFout
        ? `${e.message} Je score staat nog niet in Moodle; meld het aan je leraar.`
        : "Je score kon niet naar Moodle. Meld het aan je leraar."
    );
  }
}
