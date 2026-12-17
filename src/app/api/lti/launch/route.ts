import {
  STATE_COOKIE,
  controleerEigen,
  controleerMoodle,
  foutpagina,
  leesCookie,
  ltiInstellingen,
  onderteken,
  stateCookie,
} from "@/lib/server/lti";
import { aanmeldToken, gebruikNonce, rolVoorEmail, uidVoorEmail } from "@/lib/server/aanmelden";
import { LtiFout, leesLancering, oefeningUitPad } from "@/lib/lti/claims";
import { oefeningMetPunten } from "@/lib/server/cijfers";

/*
 * Stap 2 van een LTI 1.3-lancering. Moodle post hier het id_token. Open E-lab controleert
 * het, zoekt of maakt de Firebase-gebruiker met hetzelfde e-mailadres, en stuurt de
 * browser naar /lti/start met een custom token in het fragment (#), dat niet naar een
 * server gaat. Die pagina meldt aan en opent de oefening, de map of het keuzevenster.
 */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const inst = ltiInstellingen();
  if (!inst) {
    return foutpagina("Koppeling nog niet ingesteld", "De Moodle-koppeling van Open E-lab is nog niet ingesteld. Meld dit aan de beheerder van Open E-lab.", 503);
  }

  const formulier = await request.formData();
  const idToken = formulier.get("id_token");
  const state = formulier.get("state");
  if (typeof idToken !== "string" || typeof state !== "string") {
    // Moodle stuurt een fout terug als prompt=none niet lukt, bv. wie niet meer aangemeld is.
    const fout = formulier.get("error_description") ?? formulier.get("error");
    return foutpagina(
      "Openen vanuit Moodle lukte niet",
      typeof fout === "string" && fout
        ? `Moodle meldt: ${fout}. Laad je cursus opnieuw en probeer nog eens.`
        : "Er kwam geen geldig antwoord van Moodle. Laad je cursus opnieuw en probeer nog eens."
    );
  }

  try {
    // De state ondertekende Open E-lab zelf in /api/lti/login. Staat er ook een cookie, dan
    // moet het dezelfde zijn: zo kan niemand de lancering van een ander doorsturen.
    const { nonce } = await controleerEigen<{ nonce: string }>(inst, state, "lti-state").catch(() => {
      throw new LtiFout("Verlopen", "Het openen duurde te lang of de aanvraag klopt niet. Laad je cursus opnieuw en probeer nog eens.");
    });
    const cookie = leesCookie(request, STATE_COOKIE);
    if (cookie && cookie !== state) {
      throw new LtiFout("Aanvraag klopt niet", "Deze aanvraag hoort niet bij dit venster. Laad je cursus opnieuw en probeer nog eens.");
    }

    const payload = await controleerMoodle(inst, idToken).catch(() => {
      throw new LtiFout("Ongeldig token", "Het token van Moodle kon niet gecontroleerd worden. Kijk de registratie van de tool in Moodle na.");
    });
    if (payload.nonce !== nonce || !(await gebruikNonce(nonce))) {
      throw new LtiFout("Al gebruikt", "Deze aanvraag werd al eens gebruikt. Open de activiteit opnieuw vanuit je cursus.");
    }

    const lancering = leesLancering(payload as Record<string, unknown>, {
      toolUrl: inst.toolUrl,
      deployments: inst.deployments,
    });

    const toegang = await rolVoorEmail(lancering.email);
    if (!toegang.rol) throw new LtiFout("Geen toegang", toegang.uitleg);
    if (lancering.soort === "kiezen" && toegang.rol !== "leraar") {
      throw new LtiFout("Alleen voor leraren", "Alleen een leraar kan materiaal uit Open E-lab aan een cursus toevoegen.");
    }

    const uid = await uidVoorEmail(lancering.email, lancering.naam);
    const token = await aanmeldToken(uid);

    const fragment = new URLSearchParams({ token });
    if (lancering.soort === "link") {
      fragment.set("doel", lancering.pad);
      // Een cursist in een activiteit met een cijferkolom, bij een oefening op punten: een
      // ondertekend ticket waarmee de oefenpagina straks de score naar Moodle mag sturen.
      const oefening = oefeningUitPad(lancering.pad);
      if (lancering.cijfer && oefening && (await oefeningMetPunten(oefening))?.punten) {
        const cijfer = await onderteken(
          inst,
          {
            email: lancering.email,
            oefening,
            lineitem: lancering.cijfer.lineitem,
            gebruiker: lancering.cijfer.gebruiker,
          },
          { doelgroep: "lti-cijfer", geldig: "12h" }
        );
        fragment.set("cijfer", cijfer);
      }
    } else {
      // Wat Moodle bij het antwoord terug wil, ondertekend: de keuzepagina kan het niet wijzigen.
      const keuze = await onderteken(
        inst,
        {
          email: lancering.email,
          deploymentId: lancering.deploymentId,
          terugUrl: lancering.instellingen.terugUrl,
          meerdere: lancering.instellingen.meerdere,
          ...(lancering.instellingen.data ? { data: lancering.instellingen.data } : {}),
        },
        { doelgroep: "lti-kiezen", geldig: "1h" }
      );
      fragment.set("doel", "/lti/kiezen");
      fragment.set("keuze", keuze);
    }

    return new Response(null, {
      status: 303,
      headers: {
        Location: `${inst.toolUrl}/lti/start#${fragment.toString()}`,
        // De state is gebruikt: het cookie mag weg.
        "Set-Cookie": stateCookie("", 0),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof LtiFout) return foutpagina(e.titel, e.message);
    console.error("LTI-lancering mislukt", e);
    return foutpagina("Er liep iets mis", "Open E-lab kon je niet aanmelden vanuit Moodle. Probeer het straks opnieuw.", 500);
  }
}
