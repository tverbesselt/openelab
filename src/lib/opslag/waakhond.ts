/*
 * Een waakhond voor het live volgen van één document.
 *
 * Firestore stuurt wijzigingen door over één open verbinding. Op een gsm valt die soms stil
 * zonder fout: het scherm ging even uit, de cursist wisselde van app, of een wifinetwerk
 * houdt de stroom op. Dan ziet het toestel de volgende vraag pas na herladen.
 *
 * De waakhond vraagt het document daarom geregeld los op, langs een gewone aanvraag die
 * niet van die verbinding afhangt: meteen als het scherm terug zichtbaar wordt of het
 * toestel terug online komt, en daarna om de zoveel seconden zolang het zichtbaar is.
 * Wijkt dat af van wat het volgen het laatst doorgaf, dan geeft hij de verse versie door
 * en laat hij de verbinding opnieuw opzetten.
 */

export const WAAK_ELKE_MS = 8_000;
/** Niet vaker opnieuw verbinden dan dit: een trage verbinding wordt er niet sneller van. */
export const HERVERBIND_NA_MS = 20_000;

/** Waar de waakhond op let; in de browser is dat `window` en `document`. */
export interface Omgeving {
  zichtbaar(): boolean;
  /** Roept `bij` als het scherm zichtbaar wordt of het toestel online komt; geeft "stop". */
  bijWakker(bij: () => void): () => void;
  nu(): number;
}

export interface Waakopdracht<T> {
  /** Het document los opvragen, buiten de live verbinding om. Null: bestaat niet. */
  haal(): Promise<T | null>;
  /** Het volgen opnieuw opzetten, omdat het achterop raakte. */
  herverbind(): void;
  /** Het verse document doorgeven, zoals het volgen dat zelf zou doen. */
  geef(document: T): void;
}

/** Dezelfde inhoud, ongeacht de volgorde van de velden. */
export function vingerafdruk(waarde: unknown): string {
  return JSON.stringify(waarde, (_sleutel, w) =>
    w && typeof w === "object" && !Array.isArray(w)
      ? Object.fromEntries(Object.keys(w).sort().map((k) => [k, (w as Record<string, unknown>)[k]]))
      : w
  );
}

/**
 * Start de waakhond. Geef hem met `gezien` door wat het live volgen binnenkreeg; zo weet
 * hij wat het toestel nu toont. Hij kijkt pas als het volgen zelf al eens iets doorgaf.
 */
export function startWaakhond<T>(opdracht: Waakopdracht<T>, omgeving: Omgeving) {
  let laatste: string | null = null;
  let bezig = false;
  let gestopt = false;
  let laatsteHerverbinding = -Infinity;

  const kijk = async () => {
    if (gestopt || bezig || laatste === null || !omgeving.zichtbaar()) return;
    bezig = true;
    try {
      const vers = await opdracht.haal();
      // Weg of niet leesbaar: dat meldt het volgen zelf wel.
      if (gestopt || vers === null) return;
      const afdruk = vingerafdruk(vers);
      if (afdruk === laatste) return;
      laatste = afdruk;
      opdracht.geef(vers);
      if (omgeving.nu() - laatsteHerverbinding >= HERVERBIND_NA_MS) {
        laatsteHerverbinding = omgeving.nu();
        opdracht.herverbind();
      }
    } catch {
      // Geen verbinding: de volgende keer opnieuw.
    } finally {
      bezig = false;
    }
  };

  const klok = setInterval(kijk, WAAK_ELKE_MS);
  const stopWakker = omgeving.bijWakker(kijk);

  return {
    /** Wat het live volgen doorgaf. Geeft true als het nieuw is (en dus door mag). */
    gezien(document: T | null): boolean {
      const afdruk = vingerafdruk(document);
      if (afdruk === laatste) return false;
      laatste = document === null ? null : afdruk;
      return true;
    },
    /** Nu meteen kijken, buiten de klok om. */
    kijk,
    stop() {
      gestopt = true;
      clearInterval(klok);
      stopWakker();
    },
  };
}

/** De omgeving in een browser; buiten een browser kijkt de waakhond nooit. */
export function browserOmgeving(): Omgeving {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { zichtbaar: () => false, bijWakker: () => () => {}, nu: () => Date.now() };
  }
  return {
    zichtbaar: () => document.visibilityState === "visible",
    bijWakker(bij) {
      const zichtbaarGeworden = () => {
        if (document.visibilityState === "visible") bij();
      };
      document.addEventListener("visibilitychange", zichtbaarGeworden);
      window.addEventListener("online", bij);
      window.addEventListener("focus", bij);
      window.addEventListener("pageshow", bij);
      return () => {
        document.removeEventListener("visibilitychange", zichtbaarGeworden);
        window.removeEventListener("online", bij);
        window.removeEventListener("focus", bij);
        window.removeEventListener("pageshow", bij);
      };
    },
    nu: () => Date.now(),
  };
}
