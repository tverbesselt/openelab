// Nagebootst LTI-platform voor Open E-lab (lokaal, alleen tegen de emulators).
// Draai vanuit de projectmap, met MSYS_NO_PATHCONV=1 in Git Bash (anders wordt /oefen/... een Windows-pad).
// Gebruik: node nep-platform.mjs <toolUrl> <platformPoort> <clientId> <email> [pad]
// Serveert /mod/lti/certs.php en /mod/lti/auth.php zoals Moodle, en doorloopt login -> launch.
import http from "node:http";
import { generateKeyPair, exportJWK, SignJWT } from "jose";

const [toolUrl, poort, clientId, email, pad = "/oefen/proef1"] = process.argv.slice(2);
const KID = "nep-" + Date.now();
const iss = `http://localhost:${poort}`;
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: KID, alg: "RS256", use: "sig" };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, iss);
  if (url.pathname === "/mod/lti/certs.php") {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ keys: [jwk] }));
  }
  res.statusCode = 404;
  res.end();
});
await new Promise((r) => server.listen(Number(poort), r));

// 1. OIDC-start bij de tool
const login = await fetch(`${toolUrl}/api/lti/login?` + new URLSearchParams({
  iss, login_hint: "42", target_link_uri: `${toolUrl}/api/lti/launch`, client_id: clientId, lti_deployment_id: "1",
}), { redirect: "manual" });
const naarAuth = new URL(login.headers.get("location"));
console.log("login:", login.status, naarAuth.origin + naarAuth.pathname, "cookie:", Boolean(login.headers.get("set-cookie")));
const state = naarAuth.searchParams.get("state");
const nonce = naarAuth.searchParams.get("nonce");

// 2. Het platform maakt het id_token
const maakToken = (extra = {}) => new SignJWT({
  nonce, email, name: "Proef Persoon",
  "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiResourceLinkRequest",
  "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
  "https://purl.imsglobal.org/spec/lti/claim/deployment_id": "1",
  "https://purl.imsglobal.org/spec/lti/claim/custom": { pad },
  ...extra,
}).setProtectedHeader({ alg: "RS256", kid: KID }).setIssuer(iss).setAudience(clientId)
  .setSubject("42").setIssuedAt().setExpirationTime("1m").sign(privateKey);

const post = (idToken) => fetch(`${toolUrl}/api/lti/launch`, {
  method: "POST", redirect: "manual", body: new URLSearchParams({ id_token: idToken, state }),
});

const idToken = await maakToken();
const launch = await post(idToken);
const loc = launch.headers.get("location") ?? "";
console.log("launch:", launch.status, loc.split("#")[0]);
if (process.env.TOON) (await import("node:fs")).writeFileSync(process.env.TOON, loc);
const frag = new URLSearchParams(loc.split("#")[1] ?? "");
console.log("doel:", frag.get("doel"), "token:", frag.get("token") ? "aanwezig" : "ontbreekt");
if (launch.status !== 303) console.log((await launch.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300));

// 3. Hetzelfde token opnieuw insturen moet geweigerd worden
const nogEens = await post(idToken);
console.log("herhaald:", nogEens.status, (await nogEens.text()).match(/<h1>([^<]*)/)?.[1]);

server.close();
