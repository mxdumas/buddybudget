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

describe("sous America/Montreal (fuseau fixé par npm test)", () => {
  it("le fuseau est bien fixé", () => {
    expect(new Date("2026-12-07T12:00:00.000Z").getTimezoneOffset()).toBe(300);
  });

  it("une entrée v1 à 03 h 30 Z le 2 déc. tombe la veille, le 1er déc., en heure locale", () => {
    expect(jourDuChamp("2026-12-02T03:30:00.000Z")).toBe("2026-12-01");
    // Gardée telle quelle si le jour affiché ne change pas ; midi local sinon.
    expect(dateSaisie("2026-12-01", "2026-12-02T03:30:00.000Z")).toBe("2026-12-02T03:30:00.000Z");
    expect(dateSaisie("2026-12-02", "2026-12-02T03:30:00.000Z")).toBe("2026-12-02T17:00:00.000Z");
  });

  it("midi local, en été comme en hiver", () => {
    expect(instantDuJour("2026-07-01")).toBe("2026-07-01T16:00:00.000Z");
    expect(instantDuJour("2026-12-07")).toBe("2026-12-07T17:00:00.000Z");
  });
});
