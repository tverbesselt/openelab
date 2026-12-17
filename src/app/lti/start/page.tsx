"use client";

import React, { useEffect, useRef, useState } from "react";
import { aanmeldenMetToken } from "@/lib/firebase/client";
import { Melding } from "@/components/Melding";
import { KEUZE_SLEUTEL, LANDING_SLEUTEL, cijferSleutel } from "@/lib/lti/keuze";

/*
 * Hier komt de browser na een lancering vanuit Moodle (/api/lti/launch). Het fragment (#)
 * bevat een custom token en het doel. Het fragment gaat niet naar de server en we wissen
 * het meteen uit de adresbalk en de geschiedenis.
 */

const TOEGELATEN_DOEL = /^\/(oefen\/[A-Za-z0-9_-]+|mappen\/[A-Za-z0-9_-]+|lti\/kiezen)?$/;

export default function LtiStart() {
  const [fout, setFout] = useState(false);
  const gestart = useRef(false);

  useEffect(() => {
    // In strict mode draait dit effect twee keer; het fragment is na de eerste keer weg.
    if (gestart.current) return;
    gestart.current = true;

    const fragment = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname);

    const token = fragment.get("token");
    const doel = fragment.get("doel") ?? "/";
    const keuze = fragment.get("keuze");
    if (!token) {
      setFout(true);
      return;
    }
    if (keuze) sessionStorage.setItem(KEUZE_SLEUTEL, keuze);

    const bestemming = TOEGELATEN_DOEL.test(doel) ? doel : "/";
    sessionStorage.setItem(LANDING_SLEUTEL, bestemming);

    // Een oefening op punten in een activiteit met een cijferkolom: het ticket voor de score.
    const oefening = /^\/oefen\/([A-Za-z0-9_-]+)$/.exec(bestemming)?.[1];
    const cijfer = fragment.get("cijfer");
    if (oefening) {
      if (cijfer) sessionStorage.setItem(cijferSleutel(oefening), cijfer);
      else sessionStorage.removeItem(cijferSleutel(oefening));
    }

    // Volledig laden, niet router.replace: op een gedeelde pc kan er net iemand anders
    // aangemeld geweest zijn, en dan houden de gegevens in het geheugen die vorige persoon vast.
    aanmeldenMetToken(token)
      .then(() => window.location.replace(bestemming))
      .catch(() => setFout(true));
  }, []);

  if (fout) {
    return (
      <Melding titel="Aanmelden vanuit Moodle lukte niet">
        Open de activiteit opnieuw vanuit je cursus. Lukt het dan nog niet, meld je dan aan op
        Open E-lab met je schoolaccount.
      </Melding>
    );
  }

  return (
    <p className="text-center text-sm text-slate-500 py-20" role="status">
      Even aanmelden met je schoolaccount ...
    </p>
  );
}
