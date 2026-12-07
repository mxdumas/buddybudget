// BUD.18 : créer un Voyage financé par prélèvement et apport, modifier son
// financement, le renommer ; le Transfert « Prélèvement » qui en découle.

import { describe, expect, it } from "vitest";
import { balanceVoyage, budgetInitial, summarize } from "./budget";
import { balanceApresPrelevement, balanceBudget, balanceDisponible, lignesBudget, transferts } from "./courant";
import { etatVide, lire, type EtatV2 } from "./format";
import {
  ajouterEntreeVoyage,
  creerVoyage,
  modifierFinancement,
  modifierTaux,
  renommerVoyage,
  terminerVoyage,
  type SaisieCreation,
} from "./operations";

const MAINTENANT = new Date("2026-12-07T15:30:00.000Z");

/** Balance du Budget courant : 50 − 10 + 20 = 60. */
const base = (): EtatV2 => ({
  ...etatVide(),
  budget: {
    startBalance: 50,
    entries: [
      { id: "a", kind: "purchase", amount: 10, note: "Ciné", date: "2026-12-01T17:00:00.000Z" },
      { id: "b", kind: "topup", amount: 20, note: "", date: "2026-12-02T17:00:00.000Z" },
    ],
  },
});

const saisie = (over: Partial<SaisieCreation> = {}): SaisieCreation => ({
  id: "v1",
  nom: "  Paris ",
  start: "2027-03-01",
  end: "2027-03-10",
  foreign: "EUR",
  prelevement: 40,
  apport: 100,
  rate: { value: 0.66, manual: false },
  maintenant: MAINTENANT,
  ...over,
});

const figer = (e: EtatV2) => JSON.parse(JSON.stringify(e));

describe("creerVoyage", () => {
  it("crée le Voyage actif avec son prélèvement et son apport, sans toucher l'état reçu", () => {
    const avant = base();
    const copie = figer(avant);
    const apres = creerVoyage(avant, saisie());
    expect(avant).toEqual(copie);
    expect(apres.budget).toBe(avant.budget);
    expect(apres.archived).toBe(avant.archived);
    expect(apres.trip).toEqual({
      id: "v1",
      name: "Paris",
      start: "2027-03-01",
      end: "2027-03-10",
      foreign: "EUR",
      rate: { value: 0.66, fetchedAt: MAINTENANT.toISOString(), manual: false },
      withdrawal: 40,
      contribution: 100,
      createdAt: MAINTENANT.toISOString(),
      entries: [],
    });
    expect(budgetInitial(apres.trip!)).toBe(140);
  });

  it("un prélèvement non nul crée un Transfert « Prélèvement » daté de la création", () => {
    const apres = creerVoyage(base(), saisie());
    expect(transferts(apres)).toEqual([
      {
        voyageId: "v1",
        voyageNom: "Paris",
        archive: false,
        mouvement: "prelevement",
        montant: -40,
        date: MAINTENANT.toISOString(),
      },
    ]);
    expect(balanceBudget(apres)).toBe(20);
    expect(balanceVoyage(apres.trip!)).toBe(140);
    expect(lignesBudget(apres)[0]).toMatchObject({ type: "transfert", transfert: { mouvement: "prelevement" } });
  });

  it("sans prélèvement : aucun Transfert, le Budget courant ne bouge pas", () => {
    const apres = creerVoyage(base(), saisie({ prelevement: 0 }));
    expect(transferts(apres)).toEqual([]);
    expect(lignesBudget(apres)).toHaveLength(2);
    expect(balanceBudget(apres)).toBe(60);
    expect(balanceVoyage(apres.trip!)).toBe(100);
  });

  it("permet de prélever plus que la Balance du Budget courant", () => {
    const apres = creerVoyage(base(), saisie({ prelevement: 75 }));
    expect(balanceBudget(apres)).toBe(-15);
  });

  it("admet un Budget initial nul (prélèvement et apport à 0)", () => {
    const apres = creerVoyage(base(), saisie({ prelevement: 0, apport: 0 }));
    expect(budgetInitial(apres.trip!)).toBe(0);
  });

  it("garde un Taux saisi à la main", () => {
    expect(creerVoyage(base(), saisie({ rate: { value: 1.5, manual: true } })).trip!.rate.manual).toBe(true);
  });

  it("un départ et un retour le même jour font un Voyage d'un jour", () => {
    const apres = creerVoyage(base(), saisie({ start: "2027-03-01", end: "2027-03-01" }));
    expect(summarize(apres.trip!, "2027-02-01").days).toBe(1);
  });

  it("l'état créé se relit tel quel", () => {
    const apres = creerVoyage(base(), saisie());
    const relu = lire(JSON.parse(JSON.stringify(apres)));
    expect(relu.ok && relu.etat).toEqual(apres);
  });

  it("refuse un second Voyage actif", () => {
    const un = creerVoyage(base(), saisie());
    expect(() => creerVoyage(un, saisie({ id: "v2" }))).toThrow(/déjà/);
  });

  it.each([
    ["nom vide", { nom: "   " }, /nom/i],
    ["départ illisible", { start: "2027-02-30" }, /départ/i],
    ["retour vide", { end: "" }, /retour/i],
    ["retour avant le départ", { start: "2027-03-10", end: "2027-03-09" }, /retour/i],
    ["devise locale", { foreign: "CAD" as const }, /devise/i],
    ["prélèvement négatif", { prelevement: -1 }, /prélèvement/i],
    ["prélèvement illisible", { prelevement: Number.NaN }, /prélèvement/i],
    ["apport négatif", { apport: -0.01 }, /apport/i],
    ["apport infini", { apport: Number.POSITIVE_INFINITY }, /apport/i],
    ["taux nul", { rate: { value: 0, manual: true } }, /taux/i],
    ["taux illisible", { rate: { value: Number.NaN, manual: true } }, /taux/i],
    ["date de création illisible", { maintenant: new Date("x") }, /date/i],
  ])("refuse : %s", (_, over, motif) => {
    const avant = base();
    const copie = figer(avant);
    expect(() => creerVoyage(avant, saisie(over))).toThrow(motif);
    expect(avant).toEqual(copie);
  });
});

describe("modifierFinancement", () => {
  const cree = () => creerVoyage(base(), saisie());

  it("change prélèvement et apport ; le Transfert suit, à la même date", () => {
    const avant = cree();
    const copie = figer(avant);
    const apres = modifierFinancement(avant, { prelevement: 55, apport: 10 });
    expect(avant).toEqual(copie);
    expect(apres.trip).toEqual({ ...avant.trip, withdrawal: 55, contribution: 10 });
    expect(transferts(apres)).toEqual([expect.objectContaining({ mouvement: "prelevement", montant: -55, date: MAINTENANT.toISOString() })]);
    expect(balanceBudget(apres)).toBe(5);
    expect(balanceVoyage(apres.trip!)).toBe(65);
  });

  it("jusqu'à 0 retire le Transfert, puis de nouveau > 0 le recrée, toujours à createdAt", () => {
    const zero = modifierFinancement(cree(), { prelevement: 0, apport: 100 });
    expect(transferts(zero)).toEqual([]);
    expect(balanceBudget(zero)).toBe(60);
    expect(balanceVoyage(zero.trip!)).toBe(100);

    const encore = modifierFinancement(zero, { prelevement: 25, apport: 100 });
    expect(transferts(encore)).toEqual([expect.objectContaining({ montant: -25, date: MAINTENANT.toISOString() })]);
    expect(balanceBudget(encore)).toBe(35);
    expect(balanceVoyage(encore.trip!)).toBe(125);
  });

  it("de 0 à plus sur un Voyage créé sans prélèvement : crée le Transfert", () => {
    const sans = creerVoyage(base(), saisie({ prelevement: 0 }));
    expect(transferts(modifierFinancement(sans, { prelevement: 30, apport: 100 }))).toHaveLength(1);
  });

  it("le Budget/jour prévu et la Balance suivent", () => {
    const avant = cree(); // 140 sur 10 jours
    expect(summarize(avant.trip!, "2027-02-01").plannedPerDayLocal).toBe(14);
    const apres = modifierFinancement(avant, { prelevement: 100, apport: 100 });
    expect(summarize(apres.trip!, "2027-02-01").plannedPerDayLocal).toBe(20);
    expect(summarize(apres.trip!, "2027-02-01").balanceLocal).toBe(200);
  });

  it("garde les entrées du Voyage", () => {
    const avec = ajouterEntreeVoyage(cree(), {
      id: "e",
      kind: "purchase",
      amount: 33,
      currency: "EUR",
      note: "",
      date: "2027-03-02T17:00:00.000Z",
    });
    const apres = modifierFinancement(avec, { prelevement: 0, apport: 0 });
    expect(apres.trip!.entries).toBe(avec.trip!.entries);
    expect(balanceVoyage(apres.trip!)).toBeCloseTo(-50);
  });

  it.each([
    [{ prelevement: -1, apport: 0 }, /prélèvement/i],
    [{ prelevement: 0, apport: Number.NaN }, /apport/i],
  ])("refuse %o", (financement, motif) => {
    expect(() => modifierFinancement(cree(), financement)).toThrow(motif);
  });

  it("refuse sans Voyage actif", () => {
    expect(() => modifierFinancement(base(), { prelevement: 0, apport: 0 })).toThrow(/Aucun Voyage/);
  });
});

describe("Terminer après un prélèvement", () => {
  it("le Budget courant retrouve prélèvement + apport − dépenses", () => {
    let e = creerVoyage(base(), saisie({ prelevement: 40, apport: 0 }));
    e = ajouterEntreeVoyage(e, { id: "x", kind: "purchase", amount: 15, currency: "CAD", note: "", date: "2027-03-02T17:00:00.000Z" });
    expect(balanceBudget(e)).toBe(20);
    const fin = terminerVoyage(e, { maintenant: new Date("2027-03-11T15:00:00.000Z") });
    // Le Prélèvement reste (archivé), le Retour rend 40 − 15 = 25.
    expect(transferts(fin).map((t) => [t.mouvement, t.montant])).toEqual([
      ["prelevement", -40],
      ["retour", 25],
    ]);
    expect(balanceBudget(fin)).toBe(45);
  });
});

describe("renommerVoyage", () => {
  it("renomme le Voyage actif (nom nettoyé), sans toucher l'état reçu", () => {
    const avant = creerVoyage(base(), saisie());
    const copie = figer(avant);
    const apres = renommerVoyage(avant, "  Londres ");
    expect(avant).toEqual(copie);
    expect(apres.trip).toEqual({ ...avant.trip, name: "Londres" });
    expect(transferts(apres)[0].voyageNom).toBe("Londres");
  });

  it("refuse un nom vide ou l'absence de Voyage actif", () => {
    expect(() => renommerVoyage(creerVoyage(base(), saisie()), "  ")).toThrow(/nom/i);
    expect(() => renommerVoyage(base(), "Paris")).toThrow(/Aucun Voyage/);
  });
});

describe("avertissement de prélèvement excessif", () => {
  it("sans Voyage : la Balance disponible est celle du Budget courant", () => {
    expect(balanceDisponible(base())).toBe(60);
    expect(balanceApresPrelevement(base(), 0)).toBe(60);
    expect(balanceApresPrelevement(base(), 60)).toBe(0);
    expect(balanceApresPrelevement(base(), 75)).toBe(-15);
  });

  it("avec un Voyage : son propre prélèvement est rendu avant d'en compter un nouveau", () => {
    const e = creerVoyage(base(), saisie({ prelevement: 40 }));
    expect(balanceBudget(e)).toBe(20);
    expect(balanceDisponible(e)).toBe(60);
    expect(balanceApresPrelevement(e, 40)).toBe(20);
    expect(balanceApresPrelevement(e, 80)).toBe(-20);
    // Ce que calcule l'avertissement est bien la Balance qui en résultera.
    expect(balanceBudget(modifierFinancement(e, { prelevement: 80, apport: 100 }))).toBe(-20);
  });
});

describe("modifierTaux", () => {
  const cree = () => creerVoyage(base(), saisie());
  const PLUS_TARD = new Date("2026-12-09T10:00:00.000Z");

  it("change le Taux courant (valeur, date, à la main ou non), sans toucher l'état reçu ni les entrées", () => {
    const avec = ajouterEntreeVoyage(cree(), {
      id: "e",
      kind: "purchase",
      amount: 33,
      currency: "EUR",
      note: "",
      date: "2027-03-02T17:00:00.000Z",
    });
    const copie = figer(avec);
    const apres = modifierTaux(avec, { value: 0.7, manual: true, maintenant: PLUS_TARD });
    expect(avec).toEqual(copie);
    expect(apres.trip).toEqual({
      ...avec.trip,
      rate: { value: 0.7, fetchedAt: PLUS_TARD.toISOString(), manual: true },
    });
    expect(apres.trip!.entries).toBe(avec.trip!.entries);
    expect(apres.trip!.entries[0].rate).toBe(0.66);
    expect(modifierTaux(avec, { value: 0.71, manual: false, maintenant: PLUS_TARD }).trip!.rate.manual).toBe(false);
  });

  it.each([0, -0.5, Number.NaN, Number.POSITIVE_INFINITY])("refuse un Taux %s", (value) => {
    expect(() => modifierTaux(cree(), { value, manual: true, maintenant: PLUS_TARD })).toThrow(/taux/i);
  });

  it("refuse une date illisible ou l'absence de Voyage actif", () => {
    expect(() => modifierTaux(cree(), { value: 1, manual: true, maintenant: new Date("x") })).toThrow(/date/i);
    expect(() => modifierTaux(base(), { value: 1, manual: true, maintenant: PLUS_TARD })).toThrow(/Aucun Voyage/);
  });
});
