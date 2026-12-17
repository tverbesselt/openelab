"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LANDING_SLEUTEL } from "@/lib/lti/keuze";

/*
 * Ingesloten in Moodle (of een andere toegelaten site)? Het script in de layout zet het
 * kenmerk data-inbed op <html> vóór de eerste tekening; hier lezen componenten het uit.
 */

const geenAbonnement = () => () => {};

export function isIngesloten(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-inbed");
}

/** True wanneer Open E-lab in een iframe staat. Op de server altijd false. */
export function useIngesloten(): boolean {
  return useSyncExternalStore(geenAbonnement, isIngesloten, () => false);
}

/** Het adres van deze pagina zonder ?inbed=1, om in een eigen tabblad te openen. */
export function adresBuitenIframe(): string {
  if (typeof window === "undefined") return "/";
  const url = new URL(window.location.href);
  url.searchParams.delete("inbed");
  return url.toString();
}

/**
 * True wanneer deze pagina in het iframe rechtstreeks vanuit een Moodle-activiteit geopend
 * werd. "Terug" heeft daar geen zin: het zou de cursist uit de activiteit sturen.
 */
export function useLandingVanuitMoodle(pad: string): boolean {
  const ingesloten = useIngesloten();
  const [landing, setLanding] = useState(false);
  useEffect(() => {
    setLanding(ingesloten && sessionStorage.getItem(LANDING_SLEUTEL) === pad);
  }, [ingesloten, pad]);
  return landing;
}
