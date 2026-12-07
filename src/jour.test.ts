import { describe, expect, it } from "vitest";
import { dateSaisie, instantDuJour, jourDuChamp, jourLocal } from "./jour";

describe("instantDuJour", () => {
  it("rend midi local du jour, en ISO UTC", () => {
    expect(instantDuJour("2026-12-07")).toBe(new Date(2026, 11, 7, 12).toISOString());
    expect(instantDuJour("2026-12-07")).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("se relit par jourLocal comme le même jour", () => {
    for (const j of ["2026-01-01", "2026-03-08", "2026-11-01", "2026-12-31", "2028-02-29"])
      expect(jourLocal(new Date(instantDuJour(j)))).toBe(j);
  });
});

describe("dateSaisie", () => {
  it("un jour choisi devient midi local de ce jour", () => {
    expect(dateSaisie("2026-12-07")).toBe(new Date(2026, 11, 7, 12).toISOString());
  });

  it("à la modification, le même jour garde l'instant d'origine", () => {
    const ancienne = new Date(2026, 11, 7, 8, 15).toISOString();
    expect(dateSaisie("2026-12-07", ancienne)).toBe(ancienne);
  });

  it("à la modification, un autre jour passe à midi local", () => {
    const ancienne = new Date(2026, 11, 7, 8, 15).toISOString();
    expect(dateSaisie("2026-12-05", ancienne)).toBe(new Date(2026, 11, 5, 12).toISOString());
  });

  it("refuse un jour mal formé", () => {
    expect(() => dateSaisie("")).toThrow();
    expect(() => dateSaisie("2026-13-01")).toThrow();
  });
});

describe("jourDuChamp", () => {
  it("affiche une date existante comme son jour local", () => {
    const instant = new Date(2026, 11, 7, 23, 30).toISOString();
    expect(jourDuChamp(instant)).toBe("2026-12-07");
    expect(jourDuChamp(instantDuJour("2026-02-28"))).toBe("2026-02-28");
  });
});
