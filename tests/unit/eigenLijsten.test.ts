import { describe, expect, it } from "vitest";
import {
  alsFlashcards,
  alsParen,
  alsWoorden,
  isEigenLijstId,
  lijstAlsOefening,
  nieuwKaartId,
  nieuwLijstId,
  schoneKaarten,
  watOntbreekt,
  type EigenLijst,
} from "@/lib/eigenLijsten";
import { kaartVoorHerhaling, talenVoorHerhaling } from "@/lib/herhaalkaarten";
import { functieAan, STANDAARD_INSTELLINGEN } from "@/lib/instellingen/types";

const LIJST: EigenLijst = {
  id: "eigen-abc123",
  titel: "Woorden les 3",
  taal: "fr-FR",
  betekenisTaal: "nl-BE",
  kaarten: [
    { id: "k1", voor: "maison", achter: "het huis" },
    { id: "k2", voor: "chat", achter: "de kat" },
  ],
  gemaaktOp: "2026-12-13T09:00:00.000Z",
  bijgewerktOp: "2026-12-13T09:00:00.000Z",
};

describe("een eigen lijst van een cursist", () => {
  it("krijgt een id dat de regels aanvaarden en dat de herhaalpagina herkent", () => {
    const id = nieuwLijstId();
    expect(id).toMatch(/^eigen-[A-Za-z0-9]{6,40}$/);
    expect(isEigenLijstId(id)).toBe(true);
    expect(isEigenLijstId("ex-nt2-1")).toBe(false);
  });

  it("geeft een nieuwe kaart een id dat nog niet bestaat", () => {
    expect(nieuwKaartId([])).toBe("k1");
    expect(nieuwKaartId([{ id: "k1" }, { id: "k3" }])).toBe("k4");
    expect(nieuwKaartId([{ id: "k2" }, { id: "k3" }])).toBe("k4");
  });

  it("bewaart alleen volledige kaarten, zonder witruimte errond", () => {
    const rijen = [
      { id: "k1", voor: "  maison ", achter: "het huis" },
      { id: "k2", voor: "", achter: "" },
      { id: "k3", voor: "chat", achter: "  " },
    ];
    expect(schoneKaarten(rijen)).toEqual([{ id: "k1", voor: "maison", achter: "het huis" }]);
  });

  it("zegt wat er nog ontbreekt voor de lijst bewaard kan worden", () => {
    const leeg = { id: "k9", voor: "", achter: "" };
    expect(watOntbreekt("", LIJST.kaarten)).toContain("naam");
    expect(watOntbreekt("Les 3", [LIJST.kaarten[0], leeg])).toContain("minstens 2");
    expect(watOntbreekt("Les 3", [...LIJST.kaarten, { id: "k3", voor: "chien", achter: "" }])).toContain("één kant");
    expect(watOntbreekt("Les 3", [...LIJST.kaarten, leeg])).toBe("");
  });

  it("houdt in elke werkvorm dezelfde kaart-id's, zodat de herhaalplanning één geheel blijft", () => {
    const ids = LIJST.kaarten.map((k) => k.id);
    expect(alsFlashcards(LIJST).map((k) => k.id)).toEqual(ids);
    expect(alsWoorden(LIJST).map((k) => k.id)).toEqual(ids);
    expect(alsParen(LIJST).map((k) => k.id)).toEqual(ids);
    expect(alsWoorden(LIJST)[0]).toMatchObject({ word: "maison", translation: "het huis" });
  });

  it("komt op de herhaalpagina terug als kaart, in de juiste talen", () => {
    const oefening = lijstAlsOefening(LIJST, "Cursist 123456");
    expect(kaartVoorHerhaling(oefening, "k2")).toMatchObject({ front: "chat", back: "de kat" });
    expect(kaartVoorHerhaling(oefening, "weg")).toBeNull();
    expect(talenVoorHerhaling(oefening)).toEqual({ voorkant: "fr-FR", achterkant: "nl-BE" });
  });
});

describe("de schakelaar Zelf maken", () => {
  it("hangt af van Mijn oefeningen", () => {
    expect(functieAan("zelfmaken", STANDAARD_INSTELLINGEN)).toBe(true);
    expect(functieAan("zelfmaken", { ...STANDAARD_INSTELLINGEN, uit: ["mijnoefeningen"] })).toBe(false);
    expect(functieAan("zelfmaken", { ...STANDAARD_INSTELLINGEN, uit: ["zelfmaken"] })).toBe(false);
  });
});
