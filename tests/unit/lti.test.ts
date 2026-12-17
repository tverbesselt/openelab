import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { importJWK, jwtVerify } from "jose";
import {
  AGS_SCOPE,
  CLAIM,
  LtiFout,
  cijferkolom,
  doelpad,
  inhoudsitem,
  kolomAdres,
  leesLancering,
  oefeningUitPad,
  veiligPad,
} from "@/lib/lti/claims";
import { controleerEigen, ltiInstellingen, onderteken, publiekeSleutels } from "@/lib/server/lti";

const TOOL = "https://lab.voorbeeld.school";

function token(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    [CLAIM.versie]: "1.3.0",
    [CLAIM.deployment]: "1",
    [CLAIM.berichtsoort]: "LtiResourceLinkRequest",
    email: "S123456@voorbeeld.school",
    name: "An Peeters",
    ...extra,
  };
}

describe("veiligPad", () => {
  it("laat alleen een oefening of map door", () => {
    expect(veiligPad("/oefen/abc_12-X")).toBe("/oefen/abc_12-X");
    expect(veiligPad("/mappen/m1")).toBe("/mappen/m1");
    expect(veiligPad("/beheer")).toBeNull();
    expect(veiligPad("//kwaad.example/oefen/x")).toBeNull();
    expect(veiligPad("/oefen/../beheer")).toBeNull();
    expect(veiligPad("https://kwaad.example/oefen/x")).toBeNull();
    expect(veiligPad(42)).toBeNull();
  });
});

describe("doelpad", () => {
  it("neemt eerst de parameter pad uit de activiteit", () => {
    expect(doelpad(token({ [CLAIM.custom]: { pad: "/oefen/q1" } }), TOOL)).toBe("/oefen/q1");
  });

  it("valt terug op target_link_uri als die naar Open E-lab wijst", () => {
    expect(doelpad(token({ [CLAIM.doel]: `${TOOL}/mappen/m7` }), TOOL)).toBe("/mappen/m7");
    expect(doelpad(token({ [CLAIM.doel]: "https://elders.example/mappen/m7" }), TOOL)).toBe("/");
  });

  it("negeert een gewijzigd pad en gaat dan naar start", () => {
    expect(doelpad(token({ [CLAIM.custom]: { pad: "/beheer" } }), TOOL)).toBe("/");
    expect(doelpad(token({ [CLAIM.doel]: `${TOOL}/api/lti/launch` }), TOOL)).toBe("/");
  });
});

describe("leesLancering", () => {
  const opties = { toolUrl: TOOL, deployments: ["1"] };

  it("leest een gewone lancering", () => {
    const l = leesLancering(token({ [CLAIM.custom]: { pad: "/oefen/q1" } }), opties);
    expect(l).toEqual({
      soort: "link",
      email: "s123456@voorbeeld.school",
      naam: "An Peeters",
      deploymentId: "1",
      pad: "/oefen/q1",
    });
  });

  it("leest een Deep Linking-aanvraag", () => {
    const l = leesLancering(
      token({
        email: "speeters@voorbeeld.school",
        [CLAIM.berichtsoort]: "LtiDeepLinkingRequest",
        [CLAIM.deepLinking]: {
          deep_link_return_url: "https://moodle.example/mod/lti/contentitem_return.php",
          accept_types: ["ltiResourceLink"],
          accept_multiple: true,
          data: "abc",
        },
      }),
      opties
    );
    expect(l).toMatchObject({
      soort: "kiezen",
      instellingen: { terugUrl: "https://moodle.example/mod/lti/contentitem_return.php", meerdere: true, data: "abc" },
    });
  });

  it("weigert zonder e-mailadres, met uitleg voor de Moodle-beheerder", () => {
    expect(() => leesLancering(token({ email: undefined }), opties)).toThrow(/Deel de e-mail van de starter met de tool/);
  });

  it("weigert een onbekende deployment en een andere LTI-versie", () => {
    expect(() => leesLancering(token({ [CLAIM.deployment]: "9" }), opties)).toThrow(LtiFout);
    expect(() => leesLancering(token({ [CLAIM.versie]: "1.1" }), opties)).toThrow(LtiFout);
  });

  it("weigert Deep Linking zonder ltiResourceLink of zonder terugadres", () => {
    const dl = (instellingen: Record<string, unknown>) =>
      token({ [CLAIM.berichtsoort]: "LtiDeepLinkingRequest", [CLAIM.deepLinking]: instellingen });
    expect(() => leesLancering(dl({ deep_link_return_url: "https://m/x", accept_types: ["file"] }), opties)).toThrow(LtiFout);
    expect(() => leesLancering(dl({ accept_types: ["ltiResourceLink"] }), opties)).toThrow(LtiFout);
  });
});

describe("inhoudsitem", () => {
  it("maakt een LTI-link met het pad als parameter", () => {
    expect(inhoudsitem({ launchUrl: `${TOOL}/api/lti/launch`, soort: "map", id: "m1", titel: "Week 3" })).toEqual({
      type: "ltiResourceLink",
      title: "Week 3",
      url: `${TOOL}/api/lti/launch`,
      custom: { pad: "/mappen/m1" },
    });
  });
});

describe("cijfers (Assignment and Grade Services)", () => {
  const LEERLING = "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner";
  const LERAAR = "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor";
  const KOLOM = "https://moodle.example/mod/lti/services.php/2/lineitems/5/lineitem?type_id=1";
  const ags = (extra: Record<string, unknown> = {}) =>
    token({
      sub: "42",
      [CLAIM.rollen]: [LEERLING],
      [CLAIM.custom]: { pad: "/oefen/q1" },
      [CLAIM.ags]: { scope: [AGS_SCOPE.score, AGS_SCOPE.resultaat], lineitem: KOLOM },
      ...extra,
    });

  it("geeft een cursist in een activiteit met kolom een cijferkolom", () => {
    expect(cijferkolom(ags())).toEqual({ lineitem: KOLOM, gebruiker: "42" });
    const l = leesLancering(ags(), { toolUrl: TOOL, deployments: ["1"] });
    expect(l.soort === "link" && l.cijfer).toEqual({ lineitem: KOLOM, gebruiker: "42" });
  });

  it("geeft geen cijfer aan een leraar, zonder kolom of zonder recht om te scoren", () => {
    expect(cijferkolom(ags({ [CLAIM.rollen]: [LEERLING, LERAAR] }))).toBeNull();
    expect(cijferkolom(ags({ [CLAIM.ags]: { scope: [AGS_SCOPE.score] } }))).toBeNull();
    expect(cijferkolom(ags({ [CLAIM.ags]: { scope: [AGS_SCOPE.resultaat], lineitem: KOLOM } }))).toBeNull();
    expect(cijferkolom(ags({ [CLAIM.ags]: { scope: [AGS_SCOPE.score], lineitem: "javascript:alert(1)" } }))).toBeNull();
  });

  it("geeft geen cijfer bij een map", () => {
    const l = leesLancering(ags({ [CLAIM.custom]: { pad: "/mappen/m1" } }), { toolUrl: TOOL, deployments: ["1"] });
    expect(l.soort === "link" && l.cijfer).toBeUndefined();
  });

  it("zet scores en resultaten onder de kolom, met de type_id erachter", () => {
    expect(kolomAdres(KOLOM, "scores")).toBe(
      "https://moodle.example/mod/lti/services.php/2/lineitems/5/lineitem/scores?type_id=1"
    );
    expect(kolomAdres(KOLOM, "results", "42")).toBe(
      "https://moodle.example/mod/lti/services.php/2/lineitems/5/lineitem/results?type_id=1&user_id=42"
    );
  });

  it("leest de oefening uit het pad", () => {
    expect(oefeningUitPad("/oefen/q1")).toBe("q1");
    expect(oefeningUitPad("/mappen/q1")).toBeNull();
  });

  it("geeft een oefening op punten een cijferkolom bij Deep Linking", () => {
    expect(
      inhoudsitem({ launchUrl: `${TOOL}/api/lti/launch`, soort: "oefening", id: "q1", titel: "Toets", op: 20 })
    ).toMatchObject({
      lineItem: { scoreMaximum: 20, label: "Toets", resourceId: "oefening:q1" },
    });
    expect(
      inhoudsitem({ launchUrl: `${TOOL}/api/lti/launch`, soort: "map", id: "m1", titel: "Week", op: 20 })
    ).not.toHaveProperty("lineItem");
  });
});

describe("eigen sleutel", () => {
  const vroeger = { ...process.env };

  beforeEach(() => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.LTI_CLIENT_ID = "client-1";
    process.env.LTI_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n");
    process.env.LTI_TOOL_URL = `${TOOL}/`;
    process.env.MOODLE_URL = "https://moodle.example";
  });

  afterEach(() => {
    process.env = { ...vroeger };
  });

  it("is uit zolang client-id of sleutel ontbreekt", () => {
    delete process.env.LTI_CLIENT_ID;
    expect(ltiInstellingen()).toBeNull();
  });

  it("ondertekent tokens die alleen bij de eigen doelgroep passen", async () => {
    const inst = ltiInstellingen()!;
    expect(inst.toolUrl).toBe(TOOL);
    expect(inst.authUrl).toBe("https://moodle.example/mod/lti/auth.php");

    const state = await onderteken(inst, { nonce: "n1" }, { doelgroep: "lti-state", geldig: "10m" });
    await expect(controleerEigen(inst, state, "lti-state")).resolves.toMatchObject({ nonce: "n1" });
    await expect(controleerEigen(inst, state, "lti-kiezen")).rejects.toThrow();
  });

  it("publiceert de publieke sleutel waarmee Moodle het antwoord controleert", async () => {
    const inst = ltiInstellingen()!;
    const { keys } = await publiekeSleutels(inst);
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toHaveProperty("d");

    const jwt = await onderteken(inst, { x: 1 }, { doelgroep: inst.moodle, geldig: "5m", uitgever: inst.clientId });
    const publiek = await importJWK(keys[0], "RS256");
    const { payload, protectedHeader } = await jwtVerify(jwt, publiek, { issuer: "client-1", audience: inst.moodle });
    expect(payload.x).toBe(1);
    expect(protectedHeader.kid).toBe(keys[0].kid);
  });
});
