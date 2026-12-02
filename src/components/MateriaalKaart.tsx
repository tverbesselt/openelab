"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Share2,
  Copy,
  Trash2,
  Presentation,
  Eye,
  MoreHorizontal,
  FolderPlus,
  Lock,
  Building2,
  Trophy,
  Pencil,
  UserCheck,
  Users,
  Download,
} from "lucide-react";
import { useInstellingen } from "@/lib/instellingen/InstellingenProvider";
import { OefeningKort, Vakgroep, Zichtbaarheid } from "@/lib/types";
import {
  WERKVORMEN,
  ZICHTBAARHEID,
  inhoudSamenvatting,
  isKlassikaal,
  lesfaseLabel,
} from "@/lib/labels";
import { kanAanpassen, klassikaleStart } from "@/werkvormen/register";

interface MateriaalKaartProps {
  ex: OefeningKort;
  /** Toont de leraaracties (delen, klassikaal starten, ordenen). */
  isLeraar: boolean;
  isEigen?: boolean;
  /**
   * Mag de kijker dit aanpassen, verbergen en verwijderen? De maker altijd; een beheerder
   * ook bij gedeeld materiaal van een collega. Leeg = alleen de maker.
   */
  magBeheren?: boolean;
  /** Namen van de mappen waarin dit materiaal zit. */
  mapNamen?: string[];
  onDelen: (ex: OefeningKort) => void;
  onKopieer?: (ex: OefeningKort) => void;
  onVerwijder?: (id: string) => void;
  onInMap?: (ex: OefeningKort) => void;
  /** Alleen voor een beheerder, bij materiaal dat met de organisatie gedeeld is. */
  onInOrganisatiemap?: (ex: OefeningKort) => void;
  /** Deel met heel de school, met een vakgroep (dan met haar id) of zet terug op privé. */
  onZichtbaarheid?: (ex: OefeningKort, nieuw: Zichtbaarheid, groepId?: string) => void;
  /** De vakgroepen van de kijker: om mee te delen, en om de naam van een groep te tonen. */
  groepen?: Vakgroep[];
  /** Bewaar deze oefening als bestand. */
  onExporteer?: (ex: OefeningKort) => void;
  /** Alleen voor een beheerder, bij gedeeld materiaal van een collega: zelf de maker worden. */
  onOvernemen?: (ex: OefeningKort) => void;
  /** Staat de bibliotheek in selectiemodus, dan toont de kaart een vinkje. */
  onSelecteer?: (ex: OefeningKort) => void;
  geselecteerd?: boolean;
}

export function MateriaalKaart({
  ex,
  isLeraar,
  isEigen,
  magBeheren: magBeherenProp,
  mapNamen,
  onDelen,
  onKopieer,
  onVerwijder,
  onInMap,
  onInOrganisatiemap,
  onZichtbaarheid,
  groepen = [],
  onExporteer,
  onOvernemen,
  onSelecteer,
  geselecteerd,
}: MateriaalKaartProps) {
  const magBeheren = magBeherenProp ?? !!isEigen;
  const werkvorm = WERKVORMEN[ex.type];
  const Icon = werkvorm.icon;
  const klassikaal = isKlassikaal(ex);
  const start = klassikaleStart(ex);
  const { isAan } = useInstellingen();
  // Een Eenvoudige quiz kan ook klassikaal, als Quizwedstrijd.
  const alsWedstrijd = ex.type === "quiz" && ex.aantal > 0 && isAan("wedstrijd");
  const zichtbaarheid = ZICHTBAARHEID[ex.visibility];
  const groep = ex.visibility === "groep" ? groepen.find((g) => g.id === ex.groepId) : undefined;

  return (
    <article
      className={`relative bg-white rounded-2xl border transition-colors flex flex-col overflow-hidden ${
        geselecteerd ? "border-merk-800 ring-2 ring-merk/40" : "border-slate-200 hover:border-merk"
      }`}
    >
      {onSelecteer && (
        <label className="absolute top-3 right-3 z-10 flex items-center justify-center w-8 h-8 rounded-lg bg-white/95 border border-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={!!geselecteerd}
            onChange={() => onSelecteer(ex)}
            aria-label={`${ex.title} selecteren`}
            className="w-4 h-4 accent-merk-800"
          />
        </label>
      )}
      {ex.cover?.soort === "afbeelding" && (
        // Een omslagfoto, bijvoorbeeld uit een geïmporteerde quiz. Klein en laag, zodat de
        // titel de kaart blijft dragen.
        <img
          src={ex.cover.url}
          alt={ex.cover.alt ?? ""}
          title={ex.cover.bron ? `Beeld${ex.cover.bron.maker ? ` van ${ex.cover.bron.maker}` : ""} · ${ex.cover.bron.licentie}` : undefined}
          loading="lazy"
          className="w-full h-28 object-cover bg-slate-100"
        />
      )}
      <div className="p-5 flex-1">
        <div className="flex items-start gap-3 mb-3">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-merk-50 text-merk-900 flex items-center justify-center border border-merk/20">
            <Icon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-merk-900 leading-tight">
              {werkvorm.label}
            </p>
            <p className="text-xs text-slate-600">
              {inhoudSamenvatting(ex)} · {lesfaseLabel(ex.didacticGoal).toLowerCase()}
            </p>
          </div>
        </div>

        <h3 className="font-bold text-base text-slate-900 leading-snug mb-1 line-clamp-2">
          {ex.title}
        </h3>
        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{ex.description}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-slate-600">
          <span
            className={`px-2 py-0.5 rounded-md font-semibold ${
              klassikaal
                ? "bg-rose-50 text-rose-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {klassikaal ? "op het digibord" : "op eigen tempo"}
          </span>

          {isEigen && ex.visibility === "prive" && (
            <span
              className="px-2 py-0.5 rounded-md font-semibold bg-amber-50 text-amber-800 inline-flex items-center gap-1"
              title={zichtbaarheid.uitleg}
            >
              <Lock className="w-3 h-3" />
              {zichtbaarheid.label}
            </span>
          )}

          {ex.visibility === "groep" && (
            <span
              className="px-2 py-0.5 rounded-md font-semibold bg-indigo-50 text-indigo-800 inline-flex items-center gap-1"
              title={zichtbaarheid.uitleg}
            >
              <Users className="w-3 h-3" />
              {groep ? `Vakgroep ${groep.naam}` : "Een vakgroep"}
            </span>
          )}

          <span>{isEigen ? "van jou" : ex.creatorName}</span>

          {ex.vak && (
            <span className="px-2 py-0.5 rounded-md font-semibold bg-merk-50 text-merk-900">
              {ex.vak}
            </span>
          )}
        </div>

        {mapNamen && mapNamen.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-600 truncate" title={mapNamen.join(", ")}>
            In {mapNamen.join(" · ")}
          </p>
        )}
      </div>

      <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
        {isLeraar ? (
          <>
            <div className="flex items-center gap-1">
              <Link
                href={`/oefen/${ex.id}`}
                className="p-2 rounded-lg text-slate-500 hover:text-merk-900 hover:bg-merk-50 transition-colors"
                title="Zelf bekijken"
              >
                <Eye className="w-4 h-4" />
              </Link>

              {magBeheren && kanAanpassen(ex.type) && (
                <Link
                  href={`/bewerken/${ex.id}`}
                  className="p-2 rounded-lg text-slate-500 hover:text-merk-900 hover:bg-merk-50 transition-colors"
                  title="Aanpassen"
                  aria-label={`${ex.title} aanpassen`}
                >
                  <Pencil className="w-4 h-4" />
                </Link>
              )}

              <Menu label={`Meer voor ${ex.title}`}>
                {isEigen && onInMap && (
                  <MenuKnop icon={FolderPlus} onClick={() => onInMap(ex)}>
                    In map plaatsen
                  </MenuKnop>
                )}
                {onInOrganisatiemap && ex.visibility === "organisatie" && (
                  <MenuKnop icon={Building2} onClick={() => onInOrganisatiemap(ex)}>
                    In organisatiemap plaatsen
                  </MenuKnop>
                )}
                {isEigen && onZichtbaarheid && ex.visibility !== "organisatie" && (
                  <MenuKnop icon={Building2} onClick={() => onZichtbaarheid(ex, "organisatie")}>
                    Delen met de hele school
                  </MenuKnop>
                )}
                {isEigen &&
                  onZichtbaarheid &&
                  groepen
                    .filter((g) => !(ex.visibility === "groep" && ex.groepId === g.id))
                    .map((g) => (
                      <MenuKnop key={g.id} icon={Users} onClick={() => onZichtbaarheid(ex, "groep", g.id)}>
                        Delen met vakgroep {g.naam}
                      </MenuKnop>
                    ))}
                {magBeheren && onZichtbaarheid && ex.visibility !== "prive" && (
                  <MenuKnop icon={Lock} onClick={() => onZichtbaarheid(ex, "prive")}>
                    {isEigen ? "Terugzetten op alleen ik" : "Uit de bibliotheek halen"}
                  </MenuKnop>
                )}
                {!isEigen && magBeheren && onOvernemen && (
                  <MenuKnop icon={UserCheck} onClick={() => onOvernemen(ex)}>
                    Overnemen als maker
                  </MenuKnop>
                )}
                {onKopieer && (
                  <MenuKnop icon={Copy} onClick={() => onKopieer(ex)}>
                    {isEigen ? "Dupliceren" : "Kopiëren naar mijn materiaal"}
                  </MenuKnop>
                )}
                {onExporteer && (
                  <MenuKnop icon={Download} onClick={() => onExporteer(ex)}>
                    Bewaren als bestand
                  </MenuKnop>
                )}
                {magBeheren && onVerwijder && (
                  <MenuKnop icon={Trash2} onClick={() => onVerwijder(ex.id)} gevaarlijk>
                    Naar de prullenbak
                  </MenuKnop>
                )}
              </Menu>
            </div>

            {klassikaal ? (
              <Link
                href={start?.href ?? "/live"}
                className="px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>Start in de klas</span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                {alsWedstrijd && (
                  <Link
                    href={start?.href ?? "/live"}
                    className="px-3 py-2 rounded-xl bg-white border border-merk/40 hover:bg-merk-50 text-merk-900 font-bold text-xs transition-colors flex items-center gap-1.5"
                    title="Speel klassikaal: jij projecteert, cursisten antwoorden op hun gsm"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Klassikaal</span>
                  </Link>
                )}
                <button
                  onClick={() => onDelen(ex)}
                  className="px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{alsWedstrijd ? "Delen" : "Deel met cursisten"}</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <span className="font-mono text-xs font-bold text-merk-900 bg-merk-50 px-2 py-1 rounded-lg border border-merk/20">
              {ex.shareCode}
            </span>
            <Link
              href={`/oefen/${ex.id}`}
              className="px-3 py-2 rounded-xl bg-merk-800 hover:bg-merk-900 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Oefenen</span>
            </Link>
          </>
        )}
      </div>
    </article>
  );
}

/** Klein menu achter de drie puntjes: houdt de kaart rustig zonder acties te verstoppen. */
function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const houder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const sluit = (e: MouseEvent) => {
      if (!houder.current?.contains(e.target as Node)) setOpen(false);
    };
    const sluitBijEscape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", sluit);
    window.addEventListener("keydown", sluitBijEscape);
    return () => {
      document.removeEventListener("mousedown", sluit);
      window.removeEventListener("keydown", sluitBijEscape);
    };
  }, [open]);

  return (
    <div ref={houder} className="relative" onClick={() => setOpen(false)}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={label}
        aria-expanded={open}
        className="p-2 rounded-lg text-slate-500 hover:text-merk-900 hover:bg-merk-50 transition-colors"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute left-0 bottom-full mb-1 z-20 w-64 bg-white rounded-xl border border-slate-200 shadow-lg py-1 u-pop">
          {children}
        </div>
      )}
    </div>
  );
}

function MenuKnop({
  icon: Icon,
  onClick,
  children,
  gevaarlijk,
}: {
  icon: React.ElementType;
  onClick: () => void;
  children: React.ReactNode;
  gevaarlijk?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2.5 transition-colors ${
        gevaarlijk
          ? "text-rose-700 hover:bg-rose-50"
          : "text-slate-700 hover:bg-slate-50"
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{children}</span>
    </button>
  );
}
