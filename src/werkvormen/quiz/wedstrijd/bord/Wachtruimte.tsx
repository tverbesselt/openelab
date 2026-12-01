"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Shuffle, Users, X } from "lucide-react";
import { WedstrijdSpeler } from "@/lib/types";
import { merkTint } from "@/lib/instellingen/kleur";
import { teamNaam } from "@/werkvormen/quiz/wedstrijd/spelregels";


export function usePincode(code: string) {
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = `${window.location.origin}/live/join?code=${code}`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 280, margin: 2, color: { dark: merkTint("900"), light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [code]);
  return { qr, url, pincode: `${code.slice(0, 3)} ${code.slice(3)}` };
}

export function Wachtruimte({
  code,
  titel,
  spelers,
  teams,
  onVerwijder,
  onVerdeel,
}: {
  code: string;
  titel: string;
  spelers: WedstrijdSpeler[];
  teams: number;
  onVerwijder: (apparaat: string) => void;
  onVerdeel: () => void;
}) {
  const { qr, url, pincode } = usePincode(code);
  const gesorteerd = [...spelers].sort((a, b) => a.op.localeCompare(b.op));

  return (
    <div>
      <div className="flex flex-col md:flex-row items-start justify-between gap-6 pb-6 border-b border-white/20">
        <div>
          <span className="text-xs uppercase font-bold tracking-widest text-white/70 block mb-2">
            Quizwedstrijd · scan de code en kies een bijnaam
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight mb-3">{titel}</h1>
          <p className="text-white/80 text-sm sm:text-base">
            Surf naar <strong className="text-white">{url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</strong>{" "}
            en vul de pincode in.
          </p>
        </div>
        <div className="bg-white text-merk-900 p-4 rounded-2xl flex flex-col items-center shrink-0">
          { }
          {qr && <img src={qr} alt="QR-code om mee te doen" className="w-40 h-40 rounded-lg mb-2" />}
          <span className="text-[11px] font-semibold text-slate-500">Pincode</span>
          <span className="font-mono text-3xl font-black tracking-widest">{pincode}</span>
        </div>
      </div>

      <div className="pt-5">
        <p className="flex items-center gap-2 text-sm font-bold mb-4">
          <Users className="w-4 h-4" />
          {spelers.length === 0
            ? "Wachten op de eerste deelnemers ..."
            : `${spelers.length} ${spelers.length === 1 ? "deelnemer" : "deelnemers"}`}
        </p>
        {teams > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {Array.from({ length: teams }, (_, t) => (
                <div key={t} className="rounded-2xl bg-white/10 p-3">
                  <p className="text-sm font-black mb-2">
                    {teamNaam(t)}{" "}
                    <span className="font-bold text-white/60">
                      ({gesorteerd.filter((s) => s.team === t).length})
                    </span>
                  </p>
                  <ul className="space-y-1">
                    {gesorteerd
                      .filter((s) => s.team === t)
                      .map((s) => (
                        <Naamkaartje key={s.apparaat} speler={s} onVerwijder={onVerwijder} />
                      ))}
                  </ul>
                </div>
              ))}
            </div>

            {gesorteerd.some((s) => s.team === undefined) && (
              <div>
                <p className="text-sm font-bold text-white/70 mb-2">Nog geen team gekozen</p>
                <ul className="flex flex-wrap gap-2">
                  {gesorteerd
                    .filter((s) => s.team === undefined)
                    .map((s) => (
                      <Naamkaartje key={s.apparaat} speler={s} onVerwijder={onVerwijder} />
                    ))}
                </ul>
              </div>
            )}

            {spelers.length > 1 && (
              <button
                onClick={onVerdeel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold"
              >
                <Shuffle className="w-4 h-4" />
                Verdeel de teams gelijk
              </button>
            )}
          </div>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {gesorteerd.map((s) => (
              <Naamkaartje key={s.apparaat} speler={s} onVerwijder={onVerwijder} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Eén bijnaam in de wachtruimte, met het kruisje om ze weg te halen. */
export function Naamkaartje({
  speler,
  onVerwijder,
}: {
  speler: WedstrijdSpeler;
  onVerwijder: (apparaat: string) => void;
}) {
  return (
    <li className="u-pop inline-flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-white/15 text-sm font-bold">
      {speler.bijnaam}
      <button
        onClick={() => onVerwijder(speler.apparaat)}
        className="p-1 rounded-full text-white/60 hover:text-white hover:bg-white/20"
        aria-label={`Verwijder ${speler.bijnaam}`}
        title="Verwijder deze bijnaam"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </li>
  );
}
