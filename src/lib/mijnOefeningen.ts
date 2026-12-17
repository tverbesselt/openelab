/*
 * Mijn oefeningen: wat een aangemelde cursist opende en de mappen die hij volgt.
 *
 * Bewust zonder punten, reeksen of badges: de cursist ziet in gewone woorden wanneer hij een
 * oefening het laatst opende en hoe vaak. Alleen hijzelf leest dit, ook de leraar niet.
 */

const MAANDEN = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

/** Middernacht van die dag, in de tijdzone van de gebruiker. */
function dagVan(datum: Date): number {
  return new Date(datum.getFullYear(), datum.getMonth(), datum.getDate()).getTime();
}

/** "vandaag", "gisteren", "3 dagen geleden" of "op 14 september". */
export function wanneerInWoorden(iso: string, nu: Date = new Date()): string {
  const toen = new Date(iso);
  if (Number.isNaN(toen.getTime())) return "";
  const dagen = Math.round((dagVan(nu) - dagVan(toen)) / 86_400_000);
  if (dagen <= 0) return "vandaag";
  if (dagen === 1) return "gisteren";
  if (dagen < 7) return `${dagen} dagen geleden`;
  const jaar = toen.getFullYear() === nu.getFullYear() ? "" : ` ${toen.getFullYear()}`;
  return `op ${toen.getDate()} ${MAANDEN[toen.getMonth()]}${jaar}`;
}

/** "1 keer" of "3 keer": hoe vaak de cursist de oefening opende. */
export function kerenInWoorden(keren: number): string {
  return `${keren} keer`;
}

const TERUG_SLEUTEL = "openelab_na_aanmelden";

/** Alleen een pad binnen Open E-lab: nooit een adres van buiten. */
function isEigenPad(pad: string | null): pad is string {
  return !!pad && /^\/(?!\/)[A-Za-z0-9\-._~/]*$/.test(pad);
}

/**
 * Onthoudt waar iemand was toen hij op "Aanmelden" drukte, zodat hij daar na het aanmelden
 * weer uitkomt. In de sessie van dit tabblad: dat overleeft ook het omweggetje via Google.
 */
export function onthoudTerugNaAanmelden(pad: string): void {
  if (typeof window === "undefined" || !isEigenPad(pad)) return;
  try {
    window.sessionStorage.setItem(TERUG_SLEUTEL, pad);
  } catch {
    // Zonder sessie-opslag komt de cursist gewoon op de startpagina uit.
  }
}

/** Waar iemand na het aanmelden naartoe moet; daarna is het vergeten. */
export function terugNaAanmelden(): string {
  if (typeof window === "undefined") return "/";
  try {
    const pad = window.sessionStorage.getItem(TERUG_SLEUTEL);
    window.sessionStorage.removeItem(TERUG_SLEUTEL);
    return isEigenPad(pad) ? pad : "/";
  } catch {
    return "/";
  }
}
