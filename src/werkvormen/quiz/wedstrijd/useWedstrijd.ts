"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { opslag } from "@/lib/opslag";
import type {
  Exercise,
  LiveSessie,
  WedstrijdAntwoord,
  WedstrijdSpeler,
  WedstrijdToestand,
} from "@/lib/types";
import { spelerRijen, teamStand, verdeelTeams, type WedstrijdVraag } from "@/werkvormen/quiz/wedstrijd/spelregels";
import { sluitVraagAf, volgendeStap, vraagVoorToestellen } from "@/werkvormen/quiz/wedstrijd/verloop";

/** Hoe een vraag afliep voor de klas: genoeg om achteraf de moeilijkste aan te wijzen. */
export interface VraagStatistiek {
  antwoorden: number;
  fout: number;
}

/**
 * Het bord van de leraar als scheidsrechter van een quizwedstrijd: het volgt de sessie, de
 * spelers en de antwoorden, houdt de klok bij en zet het verloop verder. Wat er bij elke
 * stap beslist wordt, staat in verloop.ts; dit onderdeel regelt het wanneer en
 * schrijft het weg. Het scherm zelf (WedstrijdBord) toont alleen.
 */
export function useWedstrijd({
  begin,
  oefening,
  vragen,
  onStop,
}: {
  begin: LiveSessie;
  oefening: Exercise;
  vragen: WedstrijdVraag[];
  onStop: () => void;
}) {
  const code = begin.code;
  const [sessie, setSessie] = useState<LiveSessie>(begin);
  const [spelers, setSpelers] = useState<WedstrijdSpeler[]>([]);
  const [antwoorden, setAntwoorden] = useState<WedstrijdAntwoord[]>([]);
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);
  const [resterend, setResterend] = useState(0);

  const quiz = sessie.quiz as WedstrijdToestand;
  const inst = quiz.instellingen;
  const huidig = quiz.vraagNr >= 0 ? vragen[quiz.vraagNr] : undefined;
  const isDia = huidig?.bron.type === "dia";
  const isLaatste = quiz.vraagNr >= vragen.length - 1;
  // De tijd van de vraag die nu loopt: per vraag uit de quiz, of één tijd voor allemaal.
  const limiet = quiz.vraag?.seconden ?? inst.seconden;

  // Wanneer het bord elk antwoord voor het eerst zag. Zo meet het bord de snelheid, niet
  // het toestel van de cursist, en valt er niet te sjoemelen met de klok.
  const gezien = useRef(new Map<string, number>());
  const vraagStart = useRef(0);
  const sluitend = useRef(false);
  const statistiek = useRef<VraagStatistiek[]>(vragen.map(() => ({ antwoorden: 0, fout: 0 })));
  const foutPerSpeler = useRef(new Map<string, string[]>());
  const resultatenGestuurd = useRef(false);

  // De laatste stand, voor de afsluitfunctie die ook vanuit een timer loopt.
  const stand = useRef({ sessie, spelers, antwoorden });
  stand.current = { sessie, spelers, antwoorden };

  useEffect(() => {
    const stopSessie = opslag.volgSessie(code, (s) => s && setSessie(s));
    const stopSpelers = opslag.volgSpelers(code, setSpelers);
    return () => {
      stopSessie();
      stopSpelers();
    };
  }, [code]);

  useEffect(() => {
    if (quiz.vraagNr < 0) return;
    return opslag.volgWedstrijdAntwoorden(code, quiz.vraagNr, (lijst) => {
      const nu = Date.now();
      for (const a of lijst) if (!gezien.current.has(a.apparaat)) gezien.current.set(a.apparaat, nu);
      setAntwoorden(lijst);
    });
  }, [code, quiz.vraagNr]);

  const zetQuiz = useCallback(
    async (nieuw: WedstrijdToestand) => {
      await opslag.wijzigSessie(code, { quiz: nieuw });
      setSessie((s) => ({ ...s, quiz: nieuw }));
    },
    [code]
  );

  const metFoutmelding = async (actie: () => Promise<void>) => {
    if (bezig) return;
    setBezig(true);
    try {
      await actie();
      setFout("");
    } catch (e) {
      console.error("Wedstrijd bijwerken mislukt", e);
      setFout("Dat is niet gelukt. Kijk je verbinding na en probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  };

  /* ── Verloop ───────────────────────────────────────────────────────────── */

  const startVraag = (nr: number) =>
    metFoutmelding(async () => {
      const vraag = vraagVoorToestellen(vragen[nr], inst);
      gezien.current = new Map();
      sluitend.current = false;
      setAntwoorden([]);
      // Vóór het wegschrijven: een snel toestel kan antwoorden nog voor de schrijfactie klaar is.
      vraagStart.current = Date.now();
      setResterend(vraag.seconden ?? 0);
      await zetQuiz({ fase: "vraag", vraagNr: nr, aantalVragen: vragen.length, instellingen: inst, vraag });
    });

  const sluitVraag = useCallback(async () => {
    if (sluitend.current) return;
    sluitend.current = true;
    setBezig(true);

    const { sessie: s, spelers: alle, antwoorden: binnen } = stand.current;
    const q = s.quiz as WedstrijdToestand;
    const vraag = vragen[q.vraagNr];
    const afsluiting = sluitVraagAf({
      vraag,
      vraagNr: q.vraagNr,
      instellingen: q.instellingen,
      limietMs: (q.vraag?.seconden ?? q.instellingen.seconden) * 1000,
      spelers: alle,
      antwoorden: binnen,
      reactieMs: (apparaat) => (gezien.current.get(apparaat) ?? Date.now()) - vraagStart.current,
    });

    for (const apparaat of afsluiting.foutBij) {
      const lijst = foutPerSpeler.current.get(apparaat) ?? [];
      foutPerSpeler.current.set(apparaat, [...lijst, vraag.bron.id]);
    }
    statistiek.current[q.vraagNr] = { antwoorden: afsluiting.aantalAntwoorden, fout: afsluiting.aantalFout };

    try {
      // Eerst de punten, dan de fase: zo ziet een toestel zijn resultaat meteen.
      if (afsluiting.spelers.length) await opslag.werkSpelersBij(code, afsluiting.spelers);
      await zetQuiz({ ...q, fase: "uitleg", ...afsluiting.uitleg });
      setFout("");
    } catch (e) {
      console.error("Vraag afsluiten mislukt", e);
      sluitend.current = false;
      setFout("De vraag afsluiten is niet gelukt. Probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  }, [code, vragen, zetQuiz]);

  // De klok: sluit af als de tijd om is, of zodra iedereen geantwoord heeft.
  useEffect(() => {
    if (quiz.fase !== "vraag" || isDia) return;
    const tik = setInterval(() => {
      if (limiet > 0) {
        const over = Math.max(0, limiet - (Date.now() - vraagStart.current) / 1000);
        setResterend(Math.ceil(over));
        if (over <= 0) sluitVraag();
      }
    }, 250);
    return () => clearInterval(tik);
  }, [quiz.fase, limiet, isDia, sluitVraag]);

  const iedereen = spelers.length > 0 && antwoorden.length >= spelers.length;
  useEffect(() => {
    if (quiz.fase !== "vraag" || isDia || !iedereen) return;
    // Heel even wachten, zodat de laatste cursist ziet dat zijn antwoord binnen is.
    const t = setTimeout(sluitVraag, 800);
    return () => clearTimeout(t);
  }, [quiz.fase, isDia, iedereen, sluitVraag]);

  /**
   * Welke vragen fout gingen, per toestel en zonder naam, zoals bij de Eenvoudige quiz.
   * Zo ziet de maker later welke vraag het moeilijkst was.
   */
  const stuurResultaten = () => {
    if (resultatenGestuurd.current) return;
    resultatenGestuurd.current = true;
    const gespeeld = Math.max(1, quiz.vraagNr + 1);
    for (const sp of stand.current.spelers) {
      if (!sp.laatste) continue;
      opslag
        .stuurQuizresultaat(oefening.id, foutPerSpeler.current.get(sp.apparaat) ?? [], gespeeld)
        .catch(() => {});
    }
  };

  const naarPodium = () =>
    metFoutmelding(async () => {
      await zetQuiz({ ...quiz, fase: "podium" });
      stuurResultaten();
    });

  const volgende = () => {
    const stap = volgendeStap(quiz, { isDia, isLaatste });
    if (stap === "tussenstand") return metFoutmelding(() => zetQuiz({ ...quiz, fase: "tussenstand" }));
    return stap === "podium" ? naarPodium() : startVraag(quiz.vraagNr + 1);
  };

  const sluitAf = () =>
    metFoutmelding(async () => {
      await opslag.wijzigSessie(code, { status: "afgesloten" });
      onStop();
    });

  const verwijderSpeler = (apparaat: string) =>
    opslag.verwijderSpeler(code, apparaat).catch(() => setFout("Verwijderen is niet gelukt."));

  const verdeel = () =>
    opslag
      .werkSpelersBij(code, verdeelTeams(spelers, inst.teams))
      .catch(() => setFout("De teams verdelen is niet gelukt."));

  // Wat het bord toont in de tussenstand en op het podium: de teams of de spelers.
  const rijen = useMemo(
    () => (inst.teams > 0 ? teamStand(spelers, inst.teams) : spelerRijen(spelers)),
    [spelers, inst.teams]
  );

  return {
    code,
    quiz,
    inst,
    spelers,
    antwoorden,
    huidig,
    isDia,
    isLaatste,
    /** De seconden die nog resten, of null als er geen klok loopt. */
    resterend: limiet && !isDia ? resterend : null,
    rijen,
    statistiek: statistiek.current,
    fout,
    bezig,
    start: () => startVraag(0),
    sluitVraag,
    volgende,
    sluitAf,
    verwijderSpeler,
    verdeel,
  };
}
