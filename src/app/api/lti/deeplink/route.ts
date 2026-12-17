import { controleerEigen, ltiInstellingen, onderteken, willekeurig } from "@/lib/server/lti";
import { titelVan } from "@/lib/server/aanmelden";
import { oefeningMetPunten } from "@/lib/server/cijfers";
import { fout, leraarVan } from "@/lib/server/leraar";
import { CLAIM, inhoudsitem } from "@/lib/lti/claims";

/*
 * Deep Linking: de leraar koos in /lti/kiezen wat er in zijn Moodle-cursus komt. Deze
 * route maakt het antwoord voor Moodle (een LtiDeepLinkingResponse, ondertekend met de
 * sleutel van Open E-lab). De pagina post het zelf naar Moodle, dat de activiteit aanmaakt.
 */

export const dynamic = "force-dynamic";

const MAX_ITEMS = 20;

interface Keuze {
  email: string;
  deploymentId: string;
  terugUrl: string;
  meerdere: boolean;
  data?: string;
}

export async function POST(request: Request) {
  const inst = ltiInstellingen();
  if (!inst) return fout(503, "De Moodle-koppeling is nog niet ingesteld.");

  const leraar = await leraarVan(request, {
    zonderAanmelding: "Meld je opnieuw aan via Moodle.",
    geenLeraar: "Alleen een leraar kan materiaal aan een cursus toevoegen.",
  });
  if (typeof leraar !== "string") return leraar;

  const body = (await request.json().catch(() => null)) as {
    keuze?: unknown;
    items?: { soort?: unknown; id?: unknown }[];
  } | null;
  if (typeof body?.keuze !== "string" || !Array.isArray(body.items)) {
    return fout(400, "De aanvraag is onvolledig.");
  }

  let keuze: Keuze;
  try {
    keuze = await controleerEigen<Keuze & Record<string, unknown>>(inst, body.keuze, "lti-kiezen");
  } catch {
    return fout(400, "Dit keuzevenster is verlopen. Sluit het en kies opnieuw 'Activiteit of bron toevoegen' in Moodle.");
  }
  if (keuze.email !== leraar) {
    return fout(403, "Je bent in Open E-lab met een ander account aangemeld dan in Moodle.");
  }

  const gevraagd = body.items
    .filter(
      (i): i is { soort: "oefening" | "map"; id: string } =>
        (i.soort === "oefening" || i.soort === "map") &&
        typeof i.id === "string" &&
        /^[A-Za-z0-9_-]{1,64}$/.test(i.id)
    )
    .slice(0, keuze.meerdere ? MAX_ITEMS : 1);
  if (gevraagd.length === 0) return fout(400, "Kies minstens één oefening of map.");

  // Titels uit de databank, niet uit de browser: wat in Moodle komt, bestaat ook echt. Een
  // oefening op punten krijgt meteen een cijferkolom op haar totaal.
  const items = [];
  for (const item of gevraagd) {
    const oefening = item.soort === "oefening" ? await oefeningMetPunten(item.id) : null;
    const titel = oefening?.titel ?? (await titelVan(item.soort, item.id));
    if (!titel) return fout(404, "Een van de gekozen items bestaat niet meer.");
    items.push(
      inhoudsitem({
        launchUrl: `${inst.toolUrl}/api/lti/launch`,
        soort: item.soort,
        id: item.id,
        titel,
        op: oefening?.punten?.op,
      })
    );
  }

  const jwt = await onderteken(
    inst,
    {
      nonce: willekeurig(),
      [CLAIM.deployment]: keuze.deploymentId,
      [CLAIM.berichtsoort]: "LtiDeepLinkingResponse",
      [CLAIM.versie]: "1.3.0",
      [CLAIM.inhoud]: items,
      ...(keuze.data ? { [CLAIM.dlData]: keuze.data } : {}),
    },
    // Volgens de standaard is de tool hier de uitgever met zijn client-id, en Moodle de doelgroep.
    { doelgroep: inst.moodle, geldig: "5m", uitgever: inst.clientId }
  );

  return Response.json({ url: keuze.terugUrl, jwt }, { headers: { "Cache-Control": "no-store" } });
}
