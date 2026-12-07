import { describe, expect, it } from "vitest";
import { instantDuJour, jourLocal } from "./jour";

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
