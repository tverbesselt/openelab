/*
 * LTI 1.3: wat er in het token van Moodle staat, en wat Open E-lab ermee doet.
 *
 * Pure functies, zonder netwerk of Firebase, zodat ze in tests/unit/lti.test.ts los te
 * controleren zijn. De handtekening van het token controleert de route zelf (jose).
 */

export const CLAIM = {
  berichtsoort: "https://purl.imsglobal.org/spec/lti/claim/message_type",
  versie: "https://purl.imsglobal.org/spec/lti/claim/version",
  deployment: "https://purl.imsglobal.org/spec/lti/claim/deployment_id",
  rollen: "https://purl.imsglobal.org/spec/lti/claim/roles",
  context: "https://purl.imsglobal.org/spec/lti/claim/context",
  doel: "https://purl.imsglobal.org/spec/lti/claim/target_link_uri",
  custom: "https://purl.imsglobal.org/spec/lti/claim/custom",
  deepLinking: "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings",
  inhoud: "https://purl.imsglobal.org/spec/lti-dl/claim/content_items",
  dlData: "https://purl.imsglobal.org/spec/lti-dl/claim/data",
  /** Assignment and Grade Services: de cijferkolom van de activiteit, als Moodle er een heeft. */
  ags: "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint",
} as const;

/** De rechten die Open E-lab bij Moodle vraagt om een score te zetten en de vorige te lezen. */
export const AGS_SCOPE = {
  score: "https://purl.imsglobal.org/spec/lti-ags/scope/score",
  resultaat: "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
} as const;

/** Waar de score van deze cursist naartoe mag: de kolom in Moodle en wie hij daar is. */
export interface Cijferkolom {
  /** Het adres van de kolom (lineitem) in het cijferboek van Moodle. */
  lineitem: string;
  /** De gebruiker in Moodle (sub van het token). */
  gebruiker: string;
}

export interface DeepLinkInstellingen {
  /** Waar het antwoord met de gekozen activiteiten naartoe moet. */
  terugUrl: string;
  /** Mag de leraar meer dan één item tegelijk toevoegen? */
  meerdere: boolean;
  /** Ondoorzichtige waarde van Moodle die ongewijzigd terug moet. */
  data?: string;
}

export type Lancering =
  | {
      soort: "link";
      email: string;
      naam: string;
      deploymentId: string;
      pad: string;
      /** Alleen voor een cursist in een activiteit met een cijferkolom. */
      cijfer?: Cijferkolom;
    }
  | {
      soort: "kiezen";
      email: string;
      naam: string;
      deploymentId: string;
      instellingen: DeepLinkInstellingen;
    };

export class LtiFout extends Error {
  constructor(
    /** Korte titel voor de foutpagina. */
    readonly titel: string,
    melding: string
  ) {
    super(melding);
  }
}

/**
 * Alleen deze paden mogen het doel van een activiteit zijn: een oefening of een map,
 * nooit een willekeurig adres. Zo kan een gewijzigde parameter de cursist nergens anders
 * heen sturen.
 */
const TOEGELATEN_PAD = /^\/(oefen|mappen)\/[A-Za-z0-9_-]{1,64}$/;

export function veiligPad(pad: unknown): string | null {
  return typeof pad === "string" && TOEGELATEN_PAD.test(pad) ? pad : null;
}

/** Het pad voor een oefening of map, zoals het in een Moodle-activiteit komt te staan. */
export function padVoor(soort: "oefening" | "map", id: string): string {
  return soort === "map" ? `/mappen/${id}` : `/oefen/${id}`;
}

/**
 * Waar de cursist heen moet. Eerst de parameter `pad` die Open E-lab zelf in de activiteit
 * zette (Deep Linking), dan het pad uit target_link_uri als dat op Open E-lab wijst, anders
 * de startpagina.
 */
export function doelpad(payload: Record<string, unknown>, toolUrl: string): string {
  const custom = payload[CLAIM.custom] as Record<string, unknown> | undefined;
  const uitCustom = veiligPad(custom?.pad);
  if (uitCustom) return uitCustom;

  const doel = payload[CLAIM.doel];
  if (typeof doel === "string") {
    try {
      const url = new URL(doel);
      if (url.origin === new URL(toolUrl).origin) {
        const pad = veiligPad(url.pathname);
        if (pad) return pad;
      }
    } catch {
      // Geen geldig adres: dan de startpagina.
    }
  }
  return "/";
}

/**
 * Leest een gecontroleerd id_token van Moodle. Gooit een LtiFout met een uitleg die de
 * gebruiker of de Moodle-beheerder verder helpt.
 */
export function leesLancering(
  payload: Record<string, unknown>,
  opties: { toolUrl: string; deployments: string[] }
): Lancering {
  if (payload[CLAIM.versie] !== "1.3.0") {
    throw new LtiFout("Verkeerde LTI-versie", "Open E-lab werkt alleen met LTI 1.3. Vraag de Moodle-beheerder de tool als LTI 1.3 in te stellen.");
  }

  const deploymentId = String(payload[CLAIM.deployment] ?? "");
  if (!deploymentId || (opties.deployments.length > 0 && !opties.deployments.includes(deploymentId))) {
    throw new LtiFout("Onbekende koppeling", "Deze Moodle-koppeling is niet bij Open E-lab geregistreerd (deployment_id). Meld dit aan de beheerder van Open E-lab.");
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email) {
    throw new LtiFout(
      "Geen e-mailadres ontvangen",
      "Moodle gaf je e-mailadres niet door, en daaraan herkent Open E-lab wie je bent. De Moodle-beheerder zet bij de tool Open E-lab de privacy-instelling 'Deel de e-mail van de starter met de tool' op Altijd."
    );
  }
  const naam = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : email;

  const soort = payload[CLAIM.berichtsoort];
  if (soort === "LtiResourceLinkRequest") {
    const pad = doelpad(payload, opties.toolUrl);
    const cijfer = cijferkolom(payload);
    return {
      soort: "link",
      email,
      naam,
      deploymentId,
      pad,
      // Een score hoort bij één oefening, niet bij een map of de startpagina.
      ...(cijfer && oefeningUitPad(pad) ? { cijfer } : {}),
    };
  }

  if (soort === "LtiDeepLinkingRequest") {
    const dl = payload[CLAIM.deepLinking] as Record<string, unknown> | undefined;
    const terugUrl = typeof dl?.deep_link_return_url === "string" ? dl.deep_link_return_url : "";
    if (!terugUrl) {
      throw new LtiFout("Onvolledige aanvraag", "Moodle gaf geen adres mee om de gekozen activiteit naar terug te sturen.");
    }
    const soorten = Array.isArray(dl?.accept_types) ? (dl.accept_types as unknown[]) : [];
    if (soorten.length > 0 && !soorten.includes("ltiResourceLink")) {
      throw new LtiFout("Niet ondersteund", "Moodle vraagt hier een soort inhoud die Open E-lab niet kan leveren.");
    }
    return {
      soort: "kiezen",
      email,
      naam,
      deploymentId,
      instellingen: {
        terugUrl,
        meerdere: dl?.accept_multiple === true,
        data: typeof dl?.data === "string" ? dl.data : undefined,
      },
    };
  }

  throw new LtiFout("Onbekende aanvraag", "Moodle stuurde een soort LTI-bericht dat Open E-lab niet kent.");
}

/** De id van de oefening in een pad als /oefen/<id>, anders null. */
export function oefeningUitPad(pad: string): string | null {
  const m = /^\/oefen\/([A-Za-z0-9_-]{1,64})$/.exec(pad);
  return m ? m[1] : null;
}

const LEERROL = "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner";
const LESGEVERROLLEN = [
  "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#ContentDeveloper",
  "http://purl.imsglobal.org/vocab/lis/v2/institution/person#Administrator",
  "http://purl.imsglobal.org/vocab/lis/v2/system/person#Administrator",
];

/**
 * De cijferkolom uit het token, als Moodle er een gaf, Open E-lab er een score in mag zetten en
 * de gebruiker in deze cursus cursist is. Een leraar die zijn activiteit uitprobeert, krijgt
 * geen cijfer. Hier tellen de rollen van Moodle: het cijferboek is van Moodle.
 */
export function cijferkolom(payload: Record<string, unknown>): Cijferkolom | null {
  const ags = payload[CLAIM.ags] as Record<string, unknown> | undefined;
  const lineitem = typeof ags?.lineitem === "string" ? ags.lineitem : "";
  const scope = Array.isArray(ags?.scope) ? (ags.scope as unknown[]) : [];
  const gebruiker = typeof payload.sub === "string" ? payload.sub : "";
  const rollen = Array.isArray(payload[CLAIM.rollen]) ? (payload[CLAIM.rollen] as unknown[]) : [];
  if (!lineitem || !gebruiker || !scope.includes(AGS_SCOPE.score)) return null;
  if (!rollen.includes(LEERROL) || rollen.some((r) => LESGEVERROLLEN.includes(r as string))) return null;
  try {
    if (!/^https?:$/.test(new URL(lineitem).protocol)) return null;
  } catch {
    return null;
  }
  return { lineitem, gebruiker };
}

/**
 * Het adres van een dienst onder een kolom: /scores of /results. Moodle zet een
 * ?type_id=... achter de kolom; die moet achteraan blijven.
 */
export function kolomAdres(lineitem: string, dienst: "scores" | "results", gebruiker?: string): string {
  const url = new URL(lineitem);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${dienst}`;
  if (gebruiker) url.searchParams.set("user_id", gebruiker);
  return url.toString();
}

/**
 * Eén activiteit voor Moodle: een LTI-link die terug naar een oefening of map in Open E-lab
 * leidt. Staat de oefening op punten, dan maakt Moodle er meteen een cijferkolom bij.
 */
export function inhoudsitem(opties: {
  launchUrl: string;
  soort: "oefening" | "map";
  id: string;
  titel: string;
  /** Op hoeveel de oefening staat, als ze op punten staat. */
  op?: number;
}) {
  return {
    type: "ltiResourceLink",
    title: opties.titel,
    url: opties.launchUrl,
    custom: { pad: padVoor(opties.soort, opties.id) },
    ...(opties.soort === "oefening" && opties.op
      ? {
          lineItem: {
            scoreMaximum: opties.op,
            label: opties.titel,
            resourceId: `oefening:${opties.id}`,
            tag: "open-e-lab",
          },
        }
      : {}),
  };
}
