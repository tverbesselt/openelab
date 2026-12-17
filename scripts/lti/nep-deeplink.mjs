// Nagebootste Deep Linking-aanvraag tegen Open E-lab op de emulators.
// Gebruik: node nep-deeplink.mjs <toolUrl> <platformPoort> <clientId> <email>
import http from "node:http";
import { generateKeyPair, exportJWK, SignJWT, createRemoteJWKSet, jwtVerify } from "jose";

const [toolUrl, poort, clientId, email] = process.argv.slice(2);
const KID = "nep-" + Date.now();
const iss = `http://localhost:${poort}`;
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: KID, alg: "RS256", use: "sig" };
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/mod/lti/certs.php")) {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ keys: [jwk] }));
  }
  res.statusCode = 404;
  res.end();
});
await new Promise((r) => server.listen(Number(poort), r));

// Proefmateriaal in de Firestore-emulator
const fs = "http://127.0.0.1:8089/v1/projects/demo-open-elab/databases/(default)/documents";
await fetch(`${fs}/oefeningen/proef1`, {
  method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
  body: JSON.stringify({ fields: { title: { stringValue: "Proefquiz breuken" } } }),
});

// Beheer > Toegang: wie leraar is, staat in instellingen/app.
await fetch(`${fs}/instellingen/app`, {
  method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
  body: JSON.stringify({ fields: { toegang: { mapValue: { fields: {
    leraarDomeinen: { arrayValue: { values: [{ stringValue: "voorbeeld.school" }] } },
    cursistDomeinen: { arrayValue: { values: [{ stringValue: "voorbeeld.school" }] } },
    cursistPatroon: { stringValue: "s[0-9]+@voorbeeld[.]school" },
  } } } } }),
});

const login = await fetch(`${toolUrl}/api/lti/login?` + new URLSearchParams({ iss, login_hint: "7", client_id: clientId }), { redirect: "manual" });
const naarAuth = new URL(login.headers.get("location"));
const state = naarAuth.searchParams.get("state");
const nonce = naarAuth.searchParams.get("nonce");

const idToken = await new SignJWT({
  nonce, email, name: "Lien Proef",
  "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiDeepLinkingRequest",
  "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
  "https://purl.imsglobal.org/spec/lti/claim/deployment_id": "1",
  "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings": {
    deep_link_return_url: `${iss}/mod/lti/contentitem_return.php?course=2`,
    accept_types: ["ltiResourceLink"], accept_multiple: true, data: "moodle-data-123",
  },
}).setProtectedHeader({ alg: "RS256", kid: KID }).setIssuer(iss).setAudience(clientId)
  .setSubject("7").setIssuedAt().setExpirationTime("1m").sign(privateKey);

const launch = await fetch(`${toolUrl}/api/lti/launch`, {
  method: "POST", redirect: "manual", body: new URLSearchParams({ id_token: idToken, state }),
});
console.log("launch:", launch.status, launch.status === 303 ? "" : (await launch.text()).match(/<h1>([^<]*)/)?.[1]);
if (launch.status !== 303) { server.close(); process.exit(0); }
if (process.env.TOON) (await import("node:fs")).writeFileSync(process.env.TOON, launch.headers.get("location"));
if (process.env.ALLEEN_LANCEREN) { server.close(); process.exit(0); }
const frag = new URLSearchParams(launch.headers.get("location").split("#")[1]);
console.log("doel:", frag.get("doel"), "keuze:", frag.get("keuze") ? "aanwezig" : "ontbreekt");

// Aanmelden bij de Auth-emulator met het custom token, zoals de browser doet
const aanmeld = await (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=emulator", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: frag.get("token"), returnSecureToken: true }),
})).json();

const kies = (items, keuze = frag.get("keuze"), token = aanmeld.idToken) => fetch(`${toolUrl}/api/lti/deeplink`, {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ keuze, items }),
});

let r = await kies([{ soort: "oefening", id: "proef1" }, { soort: "map", id: "bestaatniet" }]);
console.log("met onbestaande map:", r.status, (await r.json()).fout);
r = await kies([{ soort: "oefening", id: "proef1" }], frag.get("keuze").slice(0, -4) + "AAAA");
console.log("gewijzigde keuze:", r.status, (await r.json()).fout);
r = await kies([{ soort: "oefening", id: "proef1" }], frag.get("keuze"), "");
console.log("zonder aanmelding:", r.status);
r = await kies([{ soort: "oefening", id: "proef1" }]);
const antwoord = await r.json();
console.log("geldig:", r.status, "terug naar", antwoord.url);

const sleutels = createRemoteJWKSet(new URL(`${toolUrl}/api/lti/jwks`));
const { payload } = await jwtVerify(antwoord.jwt, sleutels, { issuer: clientId, audience: iss });
console.log(JSON.stringify({
  soort: payload["https://purl.imsglobal.org/spec/lti/claim/message_type"],
  deployment: payload["https://purl.imsglobal.org/spec/lti/claim/deployment_id"],
  data: payload["https://purl.imsglobal.org/spec/lti-dl/claim/data"],
  items: payload["https://purl.imsglobal.org/spec/lti-dl/claim/content_items"],
}, null, 1));
server.close();
