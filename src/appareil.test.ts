import { afterEach, describe, expect, it, vi } from "vitest";
import {
  aChangeDepuisSauvegarde,
  fermerRappel,
  forcerRappel,
  lireAppareil,
  noterChangement,
  noterSauvegarde,
} from "./appareil";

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

describe("marqueur « changé depuis »", () => {
  it("note la date du dernier changement, sans toucher aux autres champs", () => {
    faux(JSON.stringify({ derniereSauvegarde: "2026-12-01T00:00:00.000Z" }));
    noterChangement(new Date("2026-12-07T15:04:05.678Z"));
    expect(lireAppareil()).toEqual({
      derniereSauvegarde: "2026-12-01T00:00:00.000Z",
      dernierChangement: "2026-12-07T15:04:05.678Z",
    });
  });

  it("ignore une date de changement invalide", () => {
    faux(JSON.stringify({ dernierChangement: "hier" }));
    expect(lireAppareil()).toEqual({});
  });

  it.each([
    ["aucun changement noté", {}, false],
    ["un changement sans Sauvegarde", { dernierChangement: "2026-12-07T10:00:00.000Z" }, true],
    [
      "un changement après la Sauvegarde",
      { derniereSauvegarde: "2026-12-07T09:00:00.000Z", dernierChangement: "2026-12-07T10:00:00.000Z" },
      true,
    ],
    [
      "une Sauvegarde après le changement",
      { derniereSauvegarde: "2026-12-07T11:00:00.000Z", dernierChangement: "2026-12-07T10:00:00.000Z" },
      false,
    ],
  ])("aChangeDepuisSauvegarde : %s", (_, appareil, attendu) => {
    expect(aChangeDepuisSauvegarde(appareil)).toBe(attendu);
  });

  it("une Restauration faite après « Sauvegarder d'abord » compte comme un changement", () => {
    faux(null);
    noterSauvegarde(new Date("2026-12-07T10:00:00.000Z"));
    noterChangement(new Date("2026-12-07T10:00:30.000Z"));
    expect(aChangeDepuisSauvegarde(lireAppareil())).toBe(true);
  });
});

describe("Rappel de sauvegarde", () => {
  it("se ferme jusqu'au lendemain : note la date locale du jour", () => {
    faux(JSON.stringify({ dernierChangement: "2026-12-07T10:00:00.000Z" }));
    fermerRappel(new Date(2026, 11, 7, 23, 30));
    expect(lireAppareil()).toEqual({ dernierChangement: "2026-12-07T10:00:00.000Z", rappelFerme: "2026-12-07" });
  });

  it.each([
    ["un nombre", 42],
    ["une chaîne qui n'est pas une date", "hier"],
    ["une date complète", "2026-12-07T10:00:00.000Z"],
  ])("ignore une fermeture illisible : %s", (_, valeur) => {
    faux(JSON.stringify({ rappelFerme: valeur }));
    expect(lireAppareil()).toEqual({});
  });

  it.each([
    ["une chaîne", "oui"],
    ["un nombre", 1],
    ["faux", false],
  ])("ignore un forçage illisible : %s", (_, valeur) => {
    faux(JSON.stringify({ rappelForce: valeur }));
    expect(lireAppareil()).toEqual({});
  });

  it("forcer (fin d'un Voyage) annule une fermeture du jour", () => {
    faux(JSON.stringify({ rappelFerme: "2026-12-07", autre: 3 }));
    forcerRappel();
    expect(lireAppareil()).toEqual({ rappelForce: true, autre: 3 });
  });

  it("une Sauvegarde réussie lève le forçage", () => {
    faux(null);
    forcerRappel();
    noterSauvegarde(new Date("2026-12-07T15:04:05.678Z"));
    expect(lireAppareil()).toEqual({ derniereSauvegarde: "2026-12-07T15:04:05.678Z" });
  });
});
