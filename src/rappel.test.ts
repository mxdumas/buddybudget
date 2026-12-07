import { describe, expect, it } from "vitest";
import type { Appareil } from "./appareil";
import { jourLocal } from "./jour";
import { afficherRappel } from "./rappel";

// Dates locales (constructeur à composantes) : les tests ne dépendent pas du fuseau.
const maintenant = new Date(2026, 11, 7, 10, 0, 0);
const ilYa = (jours: number, heures = 0) =>
  new Date(maintenant.getTime() - (jours * 24 + heures) * 3_600_000).toISOString();
const aujourdhui = jourLocal(maintenant);
const hier = jourLocal(new Date(2026, 11, 6, 23, 59));
const demain = jourLocal(new Date(2026, 11, 8, 0, 1));
const apresDemain = jourLocal(new Date(2026, 11, 9, 0, 1));
const dansLeFutur = (heures: number) => new Date(maintenant.getTime() + heures * 3_600_000).toISOString();

describe("jourLocal", () => {
  it("donne la date locale AAAA-MM-JJ", () => {
    expect(jourLocal(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
    expect(jourLocal(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});

describe("afficherRappel", () => {
  it.each<[string, Appareil, boolean]>([
    ["jamais sauvegardé, sans changement", {}, false],
    ["jamais sauvegardé, avec un changement", { dernierChangement: ilYa(0, 1) }, true],
    [
      "Sauvegarde de moins de 7 jours, changé depuis",
      { derniereSauvegarde: ilYa(6, 23), dernierChangement: ilYa(0, 1) },
      false,
    ],
    [
      "Sauvegarde de plus de 7 jours, sans changement depuis",
      { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(11) },
      false,
    ],
    [
      "Sauvegarde de plus de 7 jours, changé depuis",
      { derniereSauvegarde: ilYa(7, 1), dernierChangement: ilYa(0, 1) },
      true,
    ],
    [
      "fermé aujourd'hui",
      { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(0, 1), rappelFerme: aujourdhui },
      false,
    ],
    [
      "fermé hier : il revient",
      { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(0, 1), rappelFerme: hier },
      true,
    ],
    [
      // La Restauration note un changement après la dernière Sauvegarde.
      "Restauration sans Sauvegarde récente",
      { derniereSauvegarde: ilYa(30), dernierChangement: ilYa(0, 0.1) },
      true,
    ],
    [
      "Restauration après « Sauvegarder d'abord » : Sauvegarde trop récente",
      { derniereSauvegarde: ilYa(0, 0.2), dernierChangement: ilYa(0, 0.1) },
      false,
    ],
    [
      // Fermé sous un fuseau en avance (voyage vers l'est), puis retour au fuseau d'origine.
      "fermé « demain » (décalage horaire) : reste caché",
      { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(0, 1), rappelFerme: demain },
      false,
    ],
    [
      "fermé à une date plus lointaine : la fermeture ne compte plus",
      { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(0, 1), rappelFerme: apresDemain },
      true,
    ],
    [
      "Sauvegarde datée dans le futur (horloge corrigée) avec un changement : traitée comme ancienne",
      { derniereSauvegarde: dansLeFutur(48), dernierChangement: ilYa(0, 1) },
      true,
    ],
    [
      "Sauvegarde datée dans le futur sans aucun changement : rien",
      { derniereSauvegarde: dansLeFutur(48) },
      false,
    ],
    [
      "forcé (fin d'un Voyage) malgré une Sauvegarde de moins de 7 jours",
      { derniereSauvegarde: ilYa(1), dernierChangement: ilYa(0, 1), rappelForce: true },
      true,
    ],
    [
      "forcé puis fermé aujourd'hui",
      { derniereSauvegarde: ilYa(1), dernierChangement: ilYa(0, 1), rappelForce: true, rappelFerme: aujourdhui },
      false,
    ],
  ])("%s", (_, appareil, attendu) => {
    expect(afficherRappel(appareil, maintenant, true)).toBe(attendu);
  });

  describe("sans aucune donnée (après « Terminer » en v1)", () => {
    it.each<[string, Appareil]>([
      ["jamais sauvegardé, changement ancien", { dernierChangement: ilYa(3) }],
      ["Sauvegarde de plus de 7 jours, changement ancien", { derniereSauvegarde: ilYa(10), dernierChangement: ilYa(3) }],
      ["Sauvegarde datée dans le futur", { derniereSauvegarde: dansLeFutur(48), dernierChangement: ilYa(3) }],
      ["forcé", { dernierChangement: ilYa(3), rappelForce: true }],
    ])("caché : %s", (_, appareil) => {
      expect(afficherRappel(appareil, maintenant, false)).toBe(false);
    });

    it("le même état, avec des données, affiche le Rappel", () => {
      expect(afficherRappel({ dernierChangement: ilYa(3) }, maintenant, true)).toBe(true);
    });
  });
});
