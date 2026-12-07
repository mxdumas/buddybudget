import { afterEach, describe, expect, it, vi } from "vitest";
import { lireAppareil, noterSauvegarde } from "./appareil";

const faux = (valeur: string | null) => {
  const donnees = new Map<string, string>();
  if (valeur !== null) donnees.set("buddybudget.device", valeur);
  const stockage = {
    getItem: vi.fn((k: string) => donnees.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void donnees.set(k, v)),
    removeItem: vi.fn(),
  };
  vi.stubGlobal("localStorage", stockage);
  return stockage;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buddybudget.device", () => {
  it("n'a aucune Sauvegarde au départ", () => {
    faux(null);
    expect(lireAppareil()).toEqual({});
  });

  it("enregistre la date de la dernière Sauvegarde, sous sa propre clé", () => {
    const stockage = faux(null);
    noterSauvegarde(new Date("2026-12-07T15:04:05.678Z"));
    expect(stockage.setItem).toHaveBeenCalledTimes(1);
    expect(stockage.setItem.mock.calls[0][0]).toBe("buddybudget.device");
    expect(lireAppareil()).toEqual({ derniereSauvegarde: "2026-12-07T15:04:05.678Z" });
  });

  it("garde les autres champs de l'appareil", () => {
    faux(JSON.stringify({ derniereSauvegarde: "2026-01-01T00:00:00.000Z", autre: 3 }));
    noterSauvegarde(new Date("2026-12-07T15:04:05.678Z"));
    expect(lireAppareil()).toEqual({ derniereSauvegarde: "2026-12-07T15:04:05.678Z", autre: 3 });
  });

  it.each([
    ["du JSON invalide", "{ oups"],
    ["un tableau", "[1]"],
    ["null", "null"],
  ])("repart à vide sur %s : ce ne sont pas des données de l'app", (_, valeur) => {
    faux(valeur);
    expect(lireAppareil()).toEqual({});
  });

  it.each([
    ["un nombre", 42],
    ["une chaîne qui n'est pas une date", "hier"],
    ["une chaîne vide", ""],
  ])("ignore une date de Sauvegarde invalide : %s", (_, valeur) => {
    faux(JSON.stringify({ derniereSauvegarde: valeur }));
    expect(lireAppareil().derniereSauvegarde).toBeUndefined();
  });

  it("tolère un stockage inaccessible", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(lireAppareil()).toEqual({});
    expect(() => noterSauvegarde(new Date())).not.toThrow();
  });
});
