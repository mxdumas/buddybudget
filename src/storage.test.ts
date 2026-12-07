import { afterEach, describe, expect, it, vi } from "vitest";
import { deverrouillerEcriture, donneesStockees, loadTrip, saveTrip } from "./storage";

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

describe("donneesStockees (pour la Sauvegarde)", () => {
  it("rend la valeur stockée telle quelle, champs inconnus compris", () => {
    const brut = JSON.stringify({
      start: "2026-11-20",
      end: "2026-12-14",
      initialBudget: 600,
      local: "CAD",
      foreign: "USD",
      rate: { value: 0.71, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
      entries: [],
      inconnu: "gardé",
    });
    faux(() => brut);
    expect(loadTrip().ok).toBe(true);
    expect(donneesStockees()).toEqual(JSON.parse(brut));
  });

  it("rend null quand aucune donnée n'est stockée", () => {
    faux(() => null);
    loadTrip();
    expect(donneesStockees()).toBeNull();
  });

  it("refuse tant que les données n'ont pas été lues avec succès", () => {
    faux(() => "{ pas du json");
    loadTrip();
    expect(() => donneesStockees()).toThrow();
  });
});
