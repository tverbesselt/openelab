import { describe, expect, it } from "vitest";
import { aantalAfwijkingen, isJuist, isWoordGetypt, vergelijk } from "@/lib/dictee";

describe("isJuist", () => {
  it("kijkt niet naar hoofdletters of spaties errond", () => {
    expect(isJuist("  Fiets ", "fiets")).toBe(true);
    expect(isJuist("fits", "fiets")).toBe(false);
  });
});

describe("isWoordGetypt", () => {
  const item = { word: "la bicyclette", translation: "de fiets" };

  it("aanvaardt het gevraagde woord", () => {
    expect(isWoordGetypt("La bicyclette", item)).toBe(true);
  });

  it("aanvaardt de betekenis niet: die staat op het scherm", () => {
    expect(isWoordGetypt("de fiets", item)).toBe(false);
  });

  it("aanvaardt geen leeg of half antwoord", () => {
    expect(isWoordGetypt("", item)).toBe(false);
    expect(isWoordGetypt("la bicyclete", item)).toBe(false);
  });
});

describe("vergelijk", () => {
  it("toont welke letter ontbrak of te veel was", () => {
    expect(aantalAfwijkingen(vergelijk("fiets", "fiets"))).toBe(0);
    expect(vergelijk("fits", "fiets").filter((s) => s.soort === "ontbrak").map((s) => s.teken)).toEqual(["e"]);
    expect(vergelijk("fietts", "fiets").filter((s) => s.soort === "teveel")).toHaveLength(1);
  });
});
