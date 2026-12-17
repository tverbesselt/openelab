/*
 * Alleen op de server: de LTI 1.3-koppeling met Moodle. Open E-lab is de tool, Moodle het
 * platform. Zie docs/MOODLE_KOPPELING.md voor de registratie in Moodle.
 *
 * Instellingen (omgevingsvariabelen, zie .env.example):
 *   MOODLE_URL          adres van Moodle, ook de uitgever (iss) in zijn tokens
 *   LTI_CLIENT_ID       de client-id die Moodle bij de registratie gaf
 *   LTI_DEPLOYMENT_ID   de deployment-id(s) van Moodle, gescheiden door komma's
 *   LTI_PRIVATE_KEY     eigen RSA-sleutel (PKCS#8, PEM), een geheim
 *   LTI_TOOL_URL        het adres van Open E-lab, bv. https://lab.voorbeeld.school
 */

import { createPublicKey, randomUUID } from "node:crypto";
import {
  SignJWT,
  calculateJwkThumbprint,
  createRemoteJWKSet,
  importJWK,
  importPKCS8,
  jwtVerify,
  type JWK,
  type JWTPayload,
} from "jose";

export interface LtiInstellingen {
  moodle: string;
  clientId: string;
  deployments: string[];
  toolUrl: string;
  authUrl: string;
  keysetUrl: string;
  privateKey: string;
}

function zonderSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/** De instellingen, of null zolang LTI niet ingesteld is (dan antwoorden de routes met 503). */
export function ltiInstellingen(): LtiInstellingen | null {
  const moodle = zonderSlash(process.env.MOODLE_URL ?? "");
  const clientId = process.env.LTI_CLIENT_ID?.trim();
  // In een omgevingsvariabele staan de regeleinden soms als \n.
  const privateKey = process.env.LTI_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  const toolUrl = zonderSlash(process.env.LTI_TOOL_URL ?? "");
  if (!moodle || !toolUrl || !clientId || !privateKey) return null;
  return {
    moodle,
    clientId,
    deployments: (process.env.LTI_DEPLOYMENT_ID ?? "")
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean),
    toolUrl,
    authUrl: `${moodle}/mod/lti/auth.php`,
    keysetUrl: `${moodle}/mod/lti/certs.php`,
    privateKey,
  };
}

/* ── Eigen sleutel: ondertekent de state en het antwoord bij Deep Linking ── */

let sleutelCache: { pem: string; sleutel: CryptoKey; publiek: CryptoKey; jwk: JWK & { kid: string } } | null = null;

async function eigenSleutel(inst: LtiInstellingen) {
  if (sleutelCache?.pem === inst.privateKey) return sleutelCache;
  const sleutel = await importPKCS8(inst.privateKey, "RS256");
  const publiek = createPublicKey(inst.privateKey).export({ format: "jwk" }) as JWK;
  const kid = await calculateJwkThumbprint(publiek);
  sleutelCache = {
    pem: inst.privateKey,
    sleutel,
    publiek: (await importJWK({ ...publiek, alg: "RS256" }, "RS256")) as CryptoKey,
    jwk: { kty: publiek.kty, n: publiek.n, e: publiek.e, alg: "RS256", use: "sig", kid },
  };
  return sleutelCache;
}

/** De publieke sleutel van Open E-lab, voor /api/lti/jwks. */
export async function publiekeSleutels(inst: LtiInstellingen): Promise<{ keys: JWK[] }> {
  return { keys: [(await eigenSleutel(inst)).jwk] };
}

/** Ondertekent iets met de eigen sleutel. `doelgroep` houdt de soorten tokens uit elkaar. */
export async function onderteken(
  inst: LtiInstellingen,
  inhoud: JWTPayload,
  opties: { doelgroep: string; geldig: string; uitgever?: string }
): Promise<string> {
  const { sleutel, jwk } = await eigenSleutel(inst);
  return new SignJWT(inhoud)
    .setProtectedHeader({ alg: "RS256", kid: jwk.kid, typ: "JWT" })
    .setIssuer(opties.uitgever ?? inst.toolUrl)
    .setAudience(opties.doelgroep)
    .setIssuedAt()
    .setExpirationTime(opties.geldig)
    .sign(sleutel);
}

/** Controleert een token dat Open E-lab zelf ondertekende. */
export async function controleerEigen<T extends JWTPayload>(
  inst: LtiInstellingen,
  token: string,
  doelgroep: string
): Promise<T> {
  const { publiek } = await eigenSleutel(inst);
  const { payload } = await jwtVerify(token, publiek, {
    issuer: inst.toolUrl,
    audience: doelgroep,
    algorithms: ["RS256"],
  });
  return payload as T;
}

/* ── De tokens van Moodle ─────────────────────────────────────────────── */

const moodleSleutels = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Controleert het id_token van Moodle: handtekening, uitgever, client-id en vervaldatum. */
export async function controleerMoodle(inst: LtiInstellingen, idToken: string): Promise<JWTPayload> {
  let sleutels = moodleSleutels.get(inst.keysetUrl);
  if (!sleutels) {
    sleutels = createRemoteJWKSet(new URL(inst.keysetUrl));
    moodleSleutels.set(inst.keysetUrl, sleutels);
  }
  const { payload } = await jwtVerify(idToken, sleutels, {
    issuer: inst.moodle,
    audience: inst.clientId,
    algorithms: ["RS256"],
  });
  return payload;
}

export const willekeurig = () => randomUUID();

/* ── Antwoorden ───────────────────────────────────────────────────────── */

/** Cookie met de state, alleen voor /api/lti. Partitioned: blijft werken in een iframe. */
export const STATE_COOKIE = "openelab_lti_state";

export function stateCookie(waarde: string, maxAge: number): string {
  return `${STATE_COOKIE}=${waarde}; Path=/api/lti; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function leesCookie(request: Request, naam: string): string | null {
  const kop = request.headers.get("cookie") ?? "";
  for (const deel of kop.split(";")) {
    const [sleutel, ...rest] = deel.trim().split("=");
    if (sleutel === naam) return rest.join("=");
  }
  return null;
}

function html(tekst: string): string {
  return tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Een eenvoudige foutpagina, ook leesbaar binnen een Moodle-iframe. */
export function foutpagina(titel: string, uitleg: string, status = 400): Response {
  const pagina = `<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(titel)} · Open E-lab</title>
<style>
  body{font-family:Calibri,Carlito,Arial,sans-serif;background:#f8fafc;color:#334155;margin:0;padding:2rem 1rem}
  main{max-width:32rem;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:1rem;padding:1.5rem}
  h1{color:#1e293b;font-size:1.25rem;margin:0 0 .5rem}
  p{line-height:1.5;margin:0}
  small{display:block;margin-top:1rem;color:#64748b}
</style></head>
<body><main><h1>${html(titel)}</h1><p>${html(uitleg)}</p><small>Open E-lab · koppeling met Moodle</small></main></body></html>`;
  return new Response(pagina, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
