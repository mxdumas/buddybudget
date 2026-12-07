import { afterEach, describe, expect, it, vi } from "vitest";
import { donneesStockees, loadTrip, restaurer, saveTrip } from "./storage";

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

describe("restaurer", () => {
  const voyage = {
    start: "2026-11-20",
    end: "2026-12-14",
    initialBudget: 600,
    local: "CAD" as const,
    foreign: "USD" as const,
    rate: { value: 0.71, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    entries: [],
  };

  /** Un faux stockage qui garde vraiment ses valeurs. */
  const memoire = (initial: Record<string, string>) => {
    const donnees = new Map(Object.entries(initial));
    const stockage = {
      getItem: vi.fn((k: string) => donnees.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => void donnees.set(k, v)),
      removeItem: vi.fn((k: string) => void donnees.delete(k)),
    };
    vi.stubGlobal("localStorage", stockage);
    return donnees;
  };

  it("remplace le Voyage stocké par celui de la Sauvegarde", () => {
    const donnees = memoire({ "buddybudget.trip": JSON.stringify({ ...voyage, initialBudget: 1 }) });
    loadTrip();
    restaurer(voyage);
    expect(JSON.parse(donnees.get("buddybudget.trip")!)).toEqual(voyage);
    expect(loadTrip()).toEqual({ ok: true, version: 1, etat: voyage });
  });

  it("écrit « aucun Voyage » quand la Sauvegarde n'en a pas", () => {
    const donnees = memoire({ "buddybudget.trip": JSON.stringify(voyage) });
    loadTrip();
    restaurer(null);
    expect(donnees.has("buddybudget.trip")).toBe(false);
    expect(loadTrip()).toEqual({ ok: true, version: 1, etat: null });
  });

  it("depuis des données illisibles : lève le verrou, et en garde une copie avant de les remplacer", () => {
    const donnees = memoire({ "buddybudget.trip": "{ pas du json" });
    expect(loadTrip().ok).toBe(false);
    restaurer(voyage);
    expect(donnees.get("buddybudget.trip.illisible")).toBe("{ pas du json");
    expect(loadTrip()).toEqual({ ok: true, version: 1, etat: voyage });
    expect(() => saveTrip(voyage)).not.toThrow();
  });

  it("ne fait pas de copie quand les données étaient lisibles", () => {
    const donnees = memoire({ "buddybudget.trip": JSON.stringify(voyage) });
    loadTrip();
    restaurer(null);
    expect(donnees.has("buddybudget.trip.illisible")).toBe(false);
  });

  it("si l'écriture échoue, le verrou reste en place", () => {
    memoire({ "buddybudget.trip": "{ pas du json" });
    loadTrip();
    vi.mocked(localStorage.setItem).mockImplementation((k: string) => {
      if (k === "buddybudget.trip") throw new Error("QuotaExceededError");
    });
    expect(() => restaurer(voyage)).toThrow();
    expect(() => saveTrip(voyage)).toThrow(/refusée/);
  });
});

describe("marqueur « changé depuis » au point d'écriture", () => {
  const voyage = {
    start: "2026-11-20",
    end: "2026-12-14",
    initialBudget: 600,
    local: "CAD" as const,
    foreign: "USD" as const,
    rate: { value: 0.71, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    entries: [],
  };

  const memoire = (initial: Record<string, string>) => {
    const donnees = new Map(Object.entries(initial));
    vi.stubGlobal("localStorage", {
      getItem: vi.fn((k: string) => donnees.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => void donnees.set(k, v)),
      removeItem: vi.fn((k: string) => void donnees.delete(k)),
    });
    return donnees;
  };
  const changement = (donnees: Map<string, string>) =>
    JSON.parse(donnees.get("buddybudget.device") ?? "{}").dernierChangement;

  afterEach(() => {
    vi.useRealTimers();
  });

  it("toute écriture du parent note un changement, à l'heure de l'écriture", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T15:00:00.000Z") });
    const donnees = memoire({});
    loadTrip();
    saveTrip(voyage);
    expect(changement(donnees)).toBe("2026-12-07T15:00:00.000Z");
  });

  it("effacer toutes les données (Terminer en v1) ne note pas de changement", () => {
    // Ne pas inviter à sauvegarder des données vides par-dessus la dernière bonne Sauvegarde.
    const donnees = memoire({ "buddybudget.trip": JSON.stringify(voyage) });
    loadTrip();
    saveTrip(null);
    expect(donnees.has("buddybudget.trip")).toBe(false);
    expect(changement(donnees)).toBeUndefined();
  });

  it("une mise à jour automatique du Taux ne compte pas comme un changement", () => {
    const donnees = memoire({ "buddybudget.trip": JSON.stringify(voyage) });
    loadTrip();
    saveTrip(voyage, "automatique");
    expect(donnees.get("buddybudget.trip")).toBe(JSON.stringify(voyage));
    expect(changement(donnees)).toBeUndefined();
  });

  it("une Restauration compte comme un changement", () => {
    const donnees = memoire({ "buddybudget.trip": "{ pas du json" });
    loadTrip();
    restaurer(voyage);
    expect(changement(donnees)).toBeTypeOf("string");
  });

  it("une Restauration d'une Sauvegarde sans Voyage compte aussi comme un changement", () => {
    const donnees = memoire({ "buddybudget.trip": JSON.stringify(voyage) });
    loadTrip();
    restaurer(null);
    expect(donnees.has("buddybudget.trip")).toBe(false);
    expect(changement(donnees)).toBeTypeOf("string");
  });

  it("une écriture refusée ou échouée ne note rien", () => {
    const donnees = memoire({ "buddybudget.trip": "{ pas du json" });
    loadTrip();
    expect(() => saveTrip(voyage)).toThrow();
    expect(changement(donnees)).toBeUndefined();

    const donnees2 = memoire({});
    loadTrip();
    const ecrire = vi.mocked(localStorage.setItem).getMockImplementation()!;
    vi.mocked(localStorage.setItem).mockImplementation((k: string, v: string) => {
      if (k === "buddybudget.trip") throw new Error("QuotaExceededError");
      ecrire(k, v);
    });
    expect(() => saveTrip(voyage)).toThrow();
    expect(changement(donnees2)).toBeUndefined();
  });
});
