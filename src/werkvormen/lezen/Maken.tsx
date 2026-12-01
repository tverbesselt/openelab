"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { QuizQuestion } from "@/lib/types";
import { Veld, Foutmelding, MaakKnop, Toelichting, FeedbackKiezer, INVOER } from "@/components/maken/Velden";
import { InleesKnop } from "@/components/maken/InleesKnop";
import { bestaandVan, knopTekst, type VormProps } from "@/werkvormen/soorten";

import { OEFEN_CONFIG } from "@/werkvormen/gedeeld/oefenConfig";

export interface NieuweLeesVraag {
  vraag: string;
  juist: string;
  fout1: string;
  fout2: string;
  uitleg: string;
  /**
   * Bij aanpassen: het id van de bestaande vraag, en foute antwoorden voorbij de tweede.
   * Een leesvraag uit een voorbeeld of import kan er meer hebben dan het formulier bij het
   * maken toont; ze blijven staan in plaats van stil te verdwijnen.
   */
  id?: string;
  meerFout?: string[];
  waarOfNiet?: boolean;
  /** De antwoorden in hun bewaarde volgorde: blijven ze dezelfde, dan blijft die volgorde ook. */
  volgorde?: string[];
}

export const LEEG_LEES: NieuweLeesVraag = { vraag: "", juist: "", fout1: "", fout2: "", uitleg: "" };

/** Een bestaande vraag terug in de velden van het formulier. */
function alsLeesVraag(q: QuizQuestion): NieuweLeesVraag {
  const juistIndex = q.correctAnswers[0] ?? 0;
  const juist = q.options[juistIndex] ?? "";
  const [fout1 = "", fout2 = "", ...meerFout] = q.options.filter((_, i) => i !== juistIndex);
  // De uitleg die we zelf invulden als de leraar niets typte, komt bij het bewaren vanzelf terug.
  const uitleg = q.explanation === `Het juiste antwoord is "${juist}".` ? "" : q.explanation;
  return {
    vraag: q.question,
    juist,
    fout1,
    fout2,
    uitleg,
    id: q.id,
    ...(meerFout.length > 0 && { meerFout }),
    ...(q.type === "true_false" && { waarOfNiet: true }),
    volgorde: q.options,
  };
}

export function LezenVorm(p: VormProps) {
  const bestaand = bestaandVan(p, "lezen");
  const [titel, setTitel] = useState(bestaand?.title ?? "");
  const [tekst, setTekst] = useState(bestaand?.content.leestekst ?? "");
  const [vragen, setVragen] = useState<NieuweLeesVraag[]>(() =>
    bestaand?.content.questions.length ? bestaand.content.questions.map(alsLeesVraag) : [{ ...LEEG_LEES }]
  );
  // Nieuw: standaard een tweede poging. Bestaand zonder keuze: meteen het antwoord, zoals vroeger.
  const [tweedeKans, setTweedeKans] = useState(bestaand ? bestaand.didacticConfig.tweedeKans === true : true);

  const wijzig = (index: number, veld: "vraag" | "juist" | "fout1" | "fout2" | "uitleg", waarde: string) =>
    setVragen(vragen.map((v, i) => (i === index ? { ...v, [veld]: waarde } : v)));
  const wijzigMeerFout = (index: number, plaats: number, waarde: string) =>
    setVragen(
      vragen.map((v, i) =>
        i === index ? { ...v, meerFout: (v.meerFout ?? []).map((f, j) => (j === plaats ? waarde : f)) } : v
      )
    );

  const woorden = tekst.trim() ? tekst.trim().split(/\s+/).length : 0;

  const maak = (e: React.FormEvent) => {
    e.preventDefault();
    const bruikbaar = vragen.filter((v) => v.vraag.trim() && v.juist.trim());
    if (!tekst.trim() || bruikbaar.length === 0) {
      p.setFout("Je hebt een tekst nodig en minstens één vraag met een juist antwoord.");
      return;
    }

    // Een bestaande vraag houdt haar id; een nieuwe krijgt er een dat nog vrij is.
    const bezet = new Set(bruikbaar.flatMap((v) => (v.id ? [v.id] : [])));
    const nieuwId = () => {
      let n = 0;
      while (bezet.has(`lv-${n}`)) n++;
      bezet.add(`lv-${n}`);
      return `lv-${n}`;
    };

    const questions: QuizQuestion[] = bruikbaar.map((v) => {
      const ingevuld = [v.juist, v.fout1, v.fout2, ...(v.meerFout ?? [])].map((o) => o.trim()).filter(Boolean);
      // Het formulier zet het juiste antwoord eerst. Zijn de antwoorden niet veranderd, dan
      // houden we de volgorde zoals ze was: bij waar of niet waar husselt de speler niet.
      const zelfde =
        v.volgorde?.length === ingevuld.length &&
        [...v.volgorde].sort().join("\n") === [...ingevuld].sort().join("\n");
      const opties = zelfde ? v.volgorde! : ingevuld;
      return {
        id: v.id ?? nieuwId(),
        question: v.vraag.trim(),
        options: opties,
        correctAnswers: [opties.indexOf(ingevuld[0])],
        type: v.waarOfNiet && opties.length === 2 ? "true_false" : "multiple_choice",
        explanation: v.uitleg.trim() || `Het juiste antwoord is "${v.juist.trim()}".`,
      };
    });

    p.bewaar([
      {
        ...p.basis(),
        id: `lees-${Date.now()}`,
        title: titel.trim(),
        description: "Lees de tekst en beantwoord de vragen ernaast.",
        category: "language",
        didacticGoal: "check",
        type: "lezen",
        tags: ["Lezen", "Begrijpend lezen"],
        content: { leestekst: tekst.trim(), questions },
        didacticConfig: { ...OEFEN_CONFIG, spraakTaal: p.spraakTaal, tweedeKans },
      },
    ]);
  };

  return (
    <form onSubmit={maak} className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-5">
      <Veld label="Titel van je oefening" hint="Bijvoorbeeld: NT2 — een afspraak bij de dokter">
        <input
          type="text"
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="Titel van je oefening"
          required
          className={INVOER}
        />
      </Veld>

      <Veld
        label="De tekst"
        hint="Plak hier je tekst. Een lege regel maakt een nieuwe alinea. Hou het kort genoeg om in één keer te lezen."
      >
        <textarea
          rows={8}
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          placeholder="Je leest een korte tekst en beantwoordt daarna de vragen ..."
          required
          className={INVOER}
        />
      </Veld>

      <InleesKnop taal={p.spraakTaal} huidig={tekst} onTekst={setTekst} />

      {woorden > 0 && (
        <Toelichting>
          {woorden} {woorden === 1 ? "woord" : "woorden"}.
          {woorden > 400 && " Dat is aan de lange kant voor één scherm; overweeg te splitsen."}
          {" "}De tekst blijft naast de vragen staan, zodat de cursist niet heen en weer moet.
        </Toelichting>
      )}

      {vragen.map((vraag, index) => (
        <div key={index} className="rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Vraag {index + 1}</span>
            {vragen.length > 1 && (
              <button
                type="button"
                onClick={() => setVragen(vragen.filter((_, i) => i !== index))}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                aria-label={`Verwijder vraag ${index + 1}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <input
            type="text"
            value={vraag.vraag}
            onChange={(e) => wijzig(index, "vraag", e.target.value)}
            placeholder="Je vraag over de tekst"
            required
            className={INVOER}
          />
          <input
            type="text"
            value={vraag.juist}
            onChange={(e) => wijzig(index, "juist", e.target.value)}
            placeholder="Juist antwoord"
            required
            className="w-full p-2.5 text-sm rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold focus:border-emerald-400 focus:outline-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={vraag.fout1}
              onChange={(e) => wijzig(index, "fout1", e.target.value)}
              placeholder="Fout antwoord"
              required
              className={INVOER}
            />
            <input
              type="text"
              value={vraag.fout2}
              onChange={(e) => wijzig(index, "fout2", e.target.value)}
              placeholder="Nog een fout antwoord (mag leeg)"
              className={INVOER}
            />
            {vraag.meerFout?.map((fout, plaats) => (
              <input
                key={plaats}
                type="text"
                value={fout}
                onChange={(e) => wijzigMeerFout(index, plaats, e.target.value)}
                placeholder="Nog een fout antwoord (mag leeg)"
                aria-label={`Fout antwoord ${plaats + 3}`}
                className={INVOER}
              />
            ))}
          </div>
          <input
            type="text"
            value={vraag.uitleg}
            onChange={(e) => wijzig(index, "uitleg", e.target.value)}
            placeholder="Uitleg na het antwoord, bijvoorbeeld waar het in de tekst staat (mag leeg)"
            className={INVOER}
          />
        </div>
      ))}

      <button
        type="button"
        onClick={() => setVragen([...vragen, { ...LEEG_LEES }])}
        className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-slate-600 hover:border-merk hover:text-merk-900 font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
      >
        <Plus className="w-4 h-4" />
        <span>Nog een vraag</span>
      </button>

      <FeedbackKiezer tweedeKans={tweedeKans} onWijzig={setTweedeKans} />
      {p.taalKiezer}
      {p.bestemming}
      <Foutmelding tekst={p.fout} />
      <MaakKnop bezig={p.bezig} label={knopTekst(p, "Maak mijn leesoefening")} />
    </form>
  );
}

/* ── Werkwoorden ─────────────────────────────────────────────────────────── */
