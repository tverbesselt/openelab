import { describe, expect, it } from "vitest";
import { geldigePunten, moetDoorgeven, omgerekend, toonScore } from "@/lib/punten";
import { kanOpPunten, puntenVan } from "@/werkvormen/register";
import type { DidacticConfig, ExerciseType } from "@/lib/types";

const config = (punten?: unknown) =>
  ({ showImmediateFeedback: true, allowRetryMissed: true, enableGamification: false, punten }) as DidacticConfig;

describe("geldigePunten", () => {
  it("aanvaardt een geheel totaal tussen 1 en 1000", () => {
    expect(geldigePunten({ op: 20, poging: "beste" })).toEqual({ op: 20, poging: "beste" });
    expect(geldigePunten({ op: 9.6, poging: "eerste" })).toEqual({ op: 10, poging: "eerste" });
  });

  it("maakt van een onbekende poging de eerste", () => {
    expect(geldigePunten({ op: 10, poging: "laatste" })).toEqual({ op: 10, poging: "eerste" });
  });

  it("weigert wat geen keuze is", () => {
    expect(geldigePunten(undefined)).toBeNull();
    expect(geldigePunten({ op: 0 })).toBeNull();
    expect(geldigePunten({ op: 5000 })).toBeNull();
    expect(geldigePunten({ op: "20" })).toBeNull();
  });
});

describe("omgerekend en toonScore", () => {
  it("rekent om naar het totaal van de leraar, op een tiende", () => {
    expect(omgerekend(7, 9, 20)).toBe(15.6);
    expect(omgerekend(10, 10, 20)).toBe(20);
    expect(omgerekend(0, 4, 10)).toBe(0);
    expect(toonScore(15.6)).toBe("15,6");
    expect(toonScore(14)).toBe("14");
  });

  it("blijft binnen de grenzen", () => {
    expect(omgerekend(12, 10, 10)).toBe(10);
    expect(omgerekend(-1, 10, 10)).toBe(0);
    expect(omgerekend(3, 0, 10)).toBe(0);
  });
});

describe("moetDoorgeven", () => {
  it("geeft altijd door als Moodle nog niets heeft", () => {
    expect(moetDoorgeven("eerste", { juist: 3, totaal: 10 }, null)).toBe(true);
    expect(moetDoorgeven("beste", { juist: 3, totaal: 10 }, null)).toBe(true);
  });

  it("laat bij de eerste poging staan wat er al is", () => {
    expect(moetDoorgeven("eerste", { juist: 10, totaal: 10 }, 0.2)).toBe(false);
  });

  it("geeft bij de beste poging alleen een hogere score door", () => {
    expect(moetDoorgeven("beste", { juist: 8, totaal: 10 }, 0.7)).toBe(true);
    expect(moetDoorgeven("beste", { juist: 7, totaal: 10 }, 0.7)).toBe(false);
    expect(moetDoorgeven("beste", { juist: 6, totaal: 10 }, 0.7)).toBe(false);
  });

  it("geeft nooit een lege ronde door", () => {
    expect(moetDoorgeven("eerste", { juist: 0, totaal: 0 }, null)).toBe(false);
  });
});

describe("welke werkvormen op punten kunnen", () => {
  it("alleen wat zichzelf verbetert", () => {
    const wel: ExerciseType[] = [
      "quiz",
      "lezen",
      "fillblank",
      "zinbouwen",
      "volgorde",
      "sorteren",
      "werkwoorden",
      "rekenen",
      "matching",
      "escaperoom",
      "wordtrainer",
    ];
    const niet: ExerciseType[] = ["flashcard", "tekenen", "openvraag", "schrijven", "exitticket", "poll", "wordcloud", "timer"];
    for (const t of wel) expect(kanOpPunten(t), t).toBe(true);
    for (const t of niet) expect(kanOpPunten(t), t).toBe(false);
  });

  it("puntenVan leest de keuze alleen bij een werkvorm die het kan", () => {
    expect(puntenVan({ type: "quiz", didacticConfig: config({ op: 20, poging: "eerste" }) })).toEqual({
      op: 20,
      poging: "eerste",
    });
    expect(puntenVan({ type: "flashcard", didacticConfig: config({ op: 20, poging: "eerste" }) })).toBeNull();
    expect(puntenVan({ type: "quiz", didacticConfig: config() })).toBeNull();
  });
});
