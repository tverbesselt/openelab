import { foutpagina, ltiInstellingen, onderteken, stateCookie, willekeurig } from "@/lib/server/lti";

/*
 * Stap 1 van een LTI 1.3-lancering (OIDC third-party initiated login). Moodle stuurt de
 * browser hierheen; Open E-lab maakt een state en een nonce en stuurt hem door naar de
 * aanmeldpagina van Moodle. Moodle post daarna het id_token naar /api/lti/launch.
 *
 * De state is een token dat Open E-lab zelf ondertekent, met de nonce erin. Daardoor werkt
 * de lancering ook in een iframe waar de browser geen cookies van Open E-lab bewaart (Safari):
 * het cookie is een extra controle als het er is, geen voorwaarde.
 */

export const dynamic = "force-dynamic";

async function start(params: URLSearchParams): Promise<Response> {
  const inst = ltiInstellingen();
  if (!inst) {
    return foutpagina("Koppeling nog niet ingesteld", "De Moodle-koppeling van Open E-lab is nog niet ingesteld. Meld dit aan de beheerder van Open E-lab.", 503);
  }

  const iss = params.get("iss")?.replace(/\/+$/, "");
  const loginHint = params.get("login_hint");
  const clientId = params.get("client_id");
  if (iss !== inst.moodle || !loginHint) {
    return foutpagina("Onbekend platform", "Deze aanvraag komt niet van de Moodle die bij Open E-lab geregistreerd is.");
  }
  if (clientId && clientId !== inst.clientId) {
    return foutpagina("Onbekende koppeling", "De client-id in deze aanvraag hoort niet bij Open E-lab. Kijk de registratie van de tool in Moodle na.");
  }

  const nonce = willekeurig();
  const state = await onderteken(inst, { nonce }, { doelgroep: "lti-state", geldig: "10m" });

  const doel = new URL(inst.authUrl);
  const vraag: Record<string, string> = {
    scope: "openid",
    response_type: "id_token",
    response_mode: "form_post",
    prompt: "none",
    client_id: inst.clientId,
    redirect_uri: `${inst.toolUrl}/api/lti/launch`,
    login_hint: loginHint,
    state,
    nonce,
  };
  const berichtHint = params.get("lti_message_hint");
  if (berichtHint) vraag.lti_message_hint = berichtHint;
  for (const [sleutel, waarde] of Object.entries(vraag)) doel.searchParams.set(sleutel, waarde);

  return new Response(null, {
    status: 302,
    headers: {
      Location: doel.toString(),
      "Set-Cookie": stateCookie(state, 600),
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  return start(new URL(request.url).searchParams);
}

export async function POST(request: Request) {
  const formulier = await request.formData();
  const params = new URLSearchParams();
  formulier.forEach((waarde, sleutel) => {
    if (typeof waarde === "string") params.set(sleutel, waarde);
  });
  return start(params);
}
