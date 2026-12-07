import { afterEach, describe, expect, it, vi } from "vitest";
import { deverrouillerEcriture, loadTrip, saveTrip } from "./storage";

const faux = (getItem: () => string | null) => {
  const stockage = { getItem: vi.fn(getItem), setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal("localStorage", stockage);
  return stockage;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("verrou d'écriture", () => {
  it("refuse d'écrire après une lecture illisible, sans toucher au stockage", () => {
    const stockage = faux(() => "{ pas du json");
    expect(loadTrip()).toEqual({ ok: false, erreur: { type: "illisible" } });
    expect(() => saveTrip(null)).toThrow();
    expect(stockage.setItem).not.toHaveBeenCalled();
    expect(stockage.removeItem).not.toHaveBeenCalled();
  });

  it("laisse écrire après une lecture réussie", () => {
    const stockage = faux(() => null);
    expect(loadTrip()).toEqual({ ok: true, version: 1, etat: null });
    saveTrip(null);
    expect(stockage.removeItem).toHaveBeenCalledWith("buddybudget.trip");
  });

  it("verrouille quand le stockage est inaccessible", () => {
    faux(() => null);
    loadTrip(); // déverrouillé par une lecture réussie…
    const stockage = faux(() => {
      throw new Error("SecurityError");
    });
    expect(loadTrip()).toEqual({ ok: false, erreur: { type: "stockage-inaccessible" } });
    expect(() => saveTrip(null)).toThrow();
    expect(stockage.setItem).not.toHaveBeenCalled();
    expect(stockage.removeItem).not.toHaveBeenCalled();
  });

  it("se lève à la demande, pour la Restauration", () => {
    faux(() => "{ pas du json");
    loadTrip();
    const stockage = faux(() => null);
    deverrouillerEcriture();
    saveTrip(null);
    expect(stockage.removeItem).toHaveBeenCalled();
  });
});
