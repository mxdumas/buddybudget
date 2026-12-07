import { describe, expect, it } from "vitest";
import { balanceVoyage } from "./budget";
import { aDesDonnees, balanceBudget, transferts } from "./courant";
import { etatVide, lire, type EntreeVoyage, type EtatV2, type Voyage } from "./format";
import {
  ajouterEntreeBudget,
  auCentime,
  terminerVoyage,
  ajouterEntreeVoyage,
  modifierEntreeBudget,
  modifierEntreeVoyage,
  modifierSoldeDepart,
  supprimerEntreeBudget,
  supprimerEntreeVoyage,
} from "./operations";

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

/** Copie profonde : pour vérifier que l'état d'origine ne bouge pas. */
const figer = (e: EtatV2) => JSON.parse(JSON.stringify(e));

describe("ajouterEntreeBudget", () => {
  it("ajoute un Achat ou une Recharge et rend un nouvel état, sans toucher l'ancien", () => {
    const avant = base();
    const copie = figer(avant);
    const apres = ajouterEntreeBudget(avant, {
      id: "c",
      kind: "purchase",
      amount: 4.5,
      note: "  Bonbons ",
      date: "2026-12-03T17:00:00.000Z",
    });
    expect(avant).toEqual(copie);
    expect(apres).not.toBe(avant);
    expect(apres.budget.entries.at(-1)).toEqual({
      id: "c",
      kind: "purchase",
      amount: 4.5,
      note: "Bonbons",
      date: "2026-12-03T17:00:00.000Z",
    });
    expect(balanceBudget(apres)).toBe(50 - 10 + 20 - 4.5);
  });

  it("une Recharge augmente la Balance", () => {
    const apres = ajouterEntreeBudget(base(), { id: "c", kind: "topup", amount: 5, note: "", date: "2026-12-03T17:00:00.000Z" });
    expect(balanceBudget(apres)).toBe(65);
  });

  it.each([0, -3, Number.NaN, Number.POSITIVE_INFINITY])("refuse un montant %s", (amount) => {
    expect(() =>
      ajouterEntreeBudget(base(), { id: "c", kind: "purchase", amount, note: "", date: "2026-12-03T17:00:00.000Z" }),
    ).toThrow();
  });

  it("refuse une date illisible et un id déjà pris", () => {
    expect(() => ajouterEntreeBudget(base(), { id: "c", kind: "topup", amount: 1, note: "", date: "hier" })).toThrow();
    expect(() =>
      ajouterEntreeBudget(base(), { id: "a", kind: "topup", amount: 1, note: "", date: "2026-12-03T17:00:00.000Z" }),
    ).toThrow();
  });
});

describe("modifierEntreeBudget", () => {
  it("change montant, note et date, garde l'id, le type et la place", () => {
    const avant = base();
    const copie = figer(avant);
    const apres = modifierEntreeBudget(avant, "a", { amount: 12, note: "Cinéma", date: "2026-11-30T17:00:00.000Z" });
    expect(avant).toEqual(copie);
    expect(apres.budget.entries[0]).toEqual({
      id: "a",
      kind: "purchase",
      amount: 12,
      note: "Cinéma",
      date: "2026-11-30T17:00:00.000Z",
    });
    expect(apres.budget.entries[1]).toEqual(avant.budget.entries[1]);
    expect(balanceBudget(apres)).toBe(58);
  });

  it("refuse une entrée inconnue ou un montant invalide", () => {
    expect(() => modifierEntreeBudget(base(), "zz", { amount: 1, note: "", date: "2026-12-03T17:00:00.000Z" })).toThrow();
    expect(() => modifierEntreeBudget(base(), "a", { amount: 0, note: "", date: "2026-12-03T17:00:00.000Z" })).toThrow();
  });
});

describe("supprimerEntreeBudget", () => {
  it("retire l'entrée, sans toucher l'ancien état", () => {
    const avant = base();
    const copie = figer(avant);
    const apres = supprimerEntreeBudget(avant, "a");
    expect(avant).toEqual(copie);
    expect(apres.budget.entries.map((e) => e.id)).toEqual(["b"]);
    expect(balanceBudget(apres)).toBe(70);
  });

  it("refuse une entrée inconnue", () => {
    expect(() => supprimerEntreeBudget(base(), "zz")).toThrow();
  });
});

describe("modifierSoldeDepart", () => {
  it.each([0, -25.5, 300])("admet %s", (solde) => {
    const avant = base();
    const copie = figer(avant);
    const apres = modifierSoldeDepart(avant, solde);
    expect(avant).toEqual(copie);
    expect(apres.budget.startBalance).toBe(solde);
    expect(apres.budget.entries).toEqual(avant.budget.entries);
    expect(balanceBudget(apres)).toBe(solde - 10 + 20);
  });

  it.each([Number.NaN, Number.NEGATIVE_INFINITY])("refuse %s", (solde) => {
    expect(() => modifierSoldeDepart(base(), solde)).toThrow();
  });
});

describe("les opérations ne touchent qu'au Budget courant", () => {
  it("le Voyage actif et les Archives restent les mêmes objets", () => {
    const avant = base();
    const apres = modifierSoldeDepart(ajouterEntreeBudget(avant, { id: "c", kind: "topup", amount: 1, note: "", date: "2026-12-03T17:00:00.000Z" }), 1);
    expect(apres.trip).toBe(avant.trip);
    expect(apres.archived).toBe(avant.archived);
    expect(apres.version).toBe(2);
  });
});

// ---------- entrées d'un Voyage actif ----------

const avecVoyage = (): EtatV2 => ({
  ...etatVide(),
  trip: {
    id: "t",
    name: "Paris",
    start: "2027-03-01",
    end: "2027-03-10",
    foreign: "EUR",
    rate: { value: 0.66, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    withdrawal: 0,
    contribution: 100,
    createdAt: "2026-12-01T15:00:00.000Z",
    entries: [
      { id: "v", kind: "purchase", amount: 10, currency: "EUR", rate: 0.5, note: "Vieux", date: "2026-12-02T03:30:00.000Z" },
      { id: "r", kind: "topup", amount: 20, currency: "CAD", rate: 0.5, note: "", date: "2026-12-03T17:00:00.000Z", source: "exterieur" },
    ],
  },
});

describe("ajouterEntreeVoyage", () => {
  it("un Achat prend le Taux courant, sans source, et rend un nouvel état", () => {
    const avant = avecVoyage();
    const copie = figer(avant);
    const apres = ajouterEntreeVoyage(avant, { id: "n", kind: "purchase", amount: 4, currency: "EUR", note: " Pain ", date: "2026-12-04T17:00:00.000Z" });
    expect(avant).toEqual(copie);
    expect(apres.trip!.entries.at(-1)).toEqual({ id: "n", kind: "purchase", amount: 4, currency: "EUR", rate: 0.66, note: "Pain", date: "2026-12-04T17:00:00.000Z" });
    expect(apres.archived).toBe(avant.archived);
    expect(apres.budget).toBe(avant.budget);
  });

  it("une Recharge vient de l'extérieur", () => {
    const apres = ajouterEntreeVoyage(avecVoyage(), { id: "n", kind: "topup", amount: 5, currency: "CAD", note: "", date: "2026-12-04T17:00:00.000Z" });
    expect(apres.trip!.entries.at(-1)!.source).toBe("exterieur");
  });

  it("refuse sans Voyage actif, un montant invalide, une devise hors du Voyage, une date illisible", () => {
    const s = { id: "n", kind: "purchase" as const, amount: 4, currency: "EUR" as const, note: "", date: "2026-12-04T17:00:00.000Z" };
    expect(() => ajouterEntreeVoyage(etatVide(), s)).toThrow();
    expect(() => ajouterEntreeVoyage(avecVoyage(), { ...s, amount: 0 })).toThrow();
    expect(() => ajouterEntreeVoyage(avecVoyage(), { ...s, currency: "USD" })).toThrow();
    expect(() => ajouterEntreeVoyage(avecVoyage(), { ...s, date: "" })).toThrow();
    expect(() => ajouterEntreeVoyage(avecVoyage(), { ...s, id: "v" })).toThrow();
  });
});

describe("modifierEntreeVoyage", () => {
  it("change montant, devise, note et date ; le Taux figé, le type et la source restent", () => {
    const avant = avecVoyage();
    const copie = figer(avant);
    const apres = modifierEntreeVoyage(avant, "r", { amount: 30, currency: "EUR", note: "Mamie", date: "2026-12-05T17:00:00.000Z" });
    expect(avant).toEqual(copie);
    expect(apres.trip!.entries[1]).toEqual({ id: "r", kind: "topup", amount: 30, currency: "EUR", rate: 0.5, note: "Mamie", date: "2026-12-05T17:00:00.000Z", source: "exterieur" });
    expect(apres.trip!.entries[0]).toBe(avant.trip!.entries[0]);
  });

  it("refuse une entrée inconnue ou un montant invalide", () => {
    const s = { amount: 1, currency: "EUR" as const, note: "", date: "2026-12-05T17:00:00.000Z" };
    expect(() => modifierEntreeVoyage(avecVoyage(), "zz", s)).toThrow();
    expect(() => modifierEntreeVoyage(avecVoyage(), "v", { ...s, amount: -1 })).toThrow();
  });
});

describe("supprimerEntreeVoyage", () => {
  it("retire l'entrée, sans toucher l'ancien état", () => {
    const avant = avecVoyage();
    const copie = figer(avant);
    expect(supprimerEntreeVoyage(avant, "v").trip!.entries.map((e) => e.id)).toEqual(["r"]);
    expect(avant).toEqual(copie);
    expect(() => supprimerEntreeVoyage(avant, "zz")).toThrow();
  });
});

// ---------- Terminer un Voyage (BUD.16) ----------

describe("terminerVoyage", () => {
  const MAINTENANT = new Date("2026-12-07T15:30:00.000Z");
  const voyage = (over: Partial<Voyage> = {}): Voyage => ({
    id: "t",
    name: "Paris",
    start: "2026-12-01",
    end: "2026-12-10",
    foreign: "EUR",
    rate: { value: 0.66, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    withdrawal: 30,
    contribution: 70,
    createdAt: "2026-11-30T17:00:00.000Z",
    entries: [],
    ...over,
  });
  const avecVoyage = (over: Partial<Voyage> = {}, startBalance = 50): EtatV2 => ({
    ...etatVide(),
    budget: { startBalance, entries: [] },
    trip: voyage(over),
  });
  const achatCAD = (id: string, amount: number): EntreeVoyage => ({
    id, kind: "purchase", amount, currency: "CAD", rate: 0.66, note: "", date: "2026-12-02T17:00:00.000Z",
  });

  it("Balance positive : revenue, Transfert « Retour de la Balance » = Balance, Voyage archivé", () => {
    const avant = avecVoyage({ entries: [achatCAD("a", 25)] }); // Balance du Voyage : 100 − 25 = 75
    const budgetAvant = balanceBudget(avant); // 50 − 30 (prélèvement) = 20
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    expect(apres.trip).toBeNull();
    expect(apres.archived).toHaveLength(1);
    expect(apres.archived[0]).toEqual({ ...avant.trip, archivedAt: "2026-12-07T15:30:00.000Z", outcome: "revenue", transferred: 75 });
    expect(balanceBudget(apres)).toBe(budgetAvant + 75);
    const retour = transferts(apres).find((t) => t.mouvement === "retour")!;
    expect(retour).toMatchObject({ voyageId: "t", voyageNom: "Paris", archive: true, montant: 75, date: "2026-12-07T15:30:00.000Z" });
    // Le Prélèvement suit le Voyage archivé : toujours là.
    expect(transferts(apres).some((t) => t.mouvement === "prelevement" && t.montant === -30)).toBe(true);
  });

  it("Balance nulle : revenue, Transfert de 0, aucun sort exigé", () => {
    const avant = avecVoyage({ entries: [achatCAD("a", 100)] });
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    expect(apres.archived[0]).toMatchObject({ outcome: "revenue", transferred: 0 });
    expect(Object.is(apres.archived[0].transferred, 0)).toBe(true);
    expect(balanceBudget(apres)).toBe(balanceBudget(avant));
  });

  it("déficit reporté : Transfert négatif = Balance", () => {
    const avant = avecVoyage({ entries: [achatCAD("a", 112.4)] }); // Balance −12,40
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT, sort: "deficit-reporte" });
    expect(apres.archived[0]).toMatchObject({ outcome: "deficit-reporte", transferred: -12.4 });
    expect(balanceBudget(apres)).toBeCloseTo(balanceBudget(avant) - 12.4, 10);
    expect(transferts(apres).find((t) => t.mouvement === "deficit")).toMatchObject({ montant: -12.4, date: MAINTENANT.toISOString() });
  });

  it("déficit laissé : aucun Transfert, le Budget courant ne bouge pas", () => {
    const avant = avecVoyage({ entries: [achatCAD("a", 112.4)] });
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT, sort: "deficit-laisse" });
    expect(apres.archived[0]).toMatchObject({ outcome: "deficit-laisse", transferred: 0 });
    expect(balanceBudget(apres)).toBe(balanceBudget(avant));
    expect(transferts(apres).some((t) => t.mouvement === "retour" || t.mouvement === "deficit")).toBe(false);
  });

  it("refuse sans Voyage actif", () => {
    expect(() => terminerVoyage(etatVide(), { maintenant: MAINTENANT })).toThrow(/Aucun Voyage actif/);
  });

  it("refuse une Balance négative sans sort, ou avec un sort qui ne va pas", () => {
    const avant = avecVoyage({ entries: [achatCAD("a", 112.4)] });
    expect(() => terminerVoyage(avant, { maintenant: MAINTENANT })).toThrow();
    expect(() => terminerVoyage(avant, { maintenant: MAINTENANT, sort: "revenue" as never })).toThrow();
  });

  it("refuse un sort de déficit quand la Balance n'est pas négative", () => {
    const avant = avecVoyage();
    expect(() => terminerVoyage(avant, { maintenant: MAINTENANT, sort: "deficit-reporte" })).toThrow();
    expect(() => terminerVoyage(avant, { maintenant: MAINTENANT, sort: "deficit-laisse" })).toThrow();
  });

  it("refuse une date de fin invalide", () => {
    expect(() => terminerVoyage(avecVoyage(), { maintenant: new Date(Number.NaN) })).toThrow();
  });

  it("calcule la Balance au Taux propre de chaque entrée, jamais au Taux du jour", () => {
    const avant = avecVoyage({
      foreign: "USD",
      rate: { value: 0.5, fetchedAt: "2026-12-06T15:42:10.123Z", manual: true }, // Taux du jour, très différent
      withdrawal: 0,
      contribution: 200,
      entries: [
        { id: "u1", kind: "purchase", amount: 36, currency: "USD", rate: 0.72, note: "", date: "2026-12-02T17:00:00.000Z" }, // 50 CAD
        { id: "u2", kind: "purchase", amount: 32, currency: "USD", rate: 0.8, note: "", date: "2026-12-03T17:00:00.000Z" }, // 40 CAD
        { id: "u3", kind: "topup", amount: 18, currency: "USD", rate: 0.6, note: "", date: "2026-12-04T17:00:00.000Z", source: "exterieur" }, // 30 CAD
      ],
    });
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    expect(apres.archived[0].transferred).toBe(140); // 200 − 50 − 40 + 30
    expect(apres.archived[0].entries.map((e) => e.rate)).toEqual([0.72, 0.8, 0.6]);
  });

  it("arrondit le Transfert au centime, comme il est affiché", () => {
    // 12,75 USD à 0,7142 = 17,8521… CAD
    const avant = avecVoyage({
      foreign: "USD", withdrawal: 0, contribution: 20,
      entries: [{ id: "u", kind: "purchase", amount: 12.75, currency: "USD", rate: 0.7142, note: "", date: "2026-12-02T17:00:00.000Z" }],
    });
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    expect(apres.archived[0].transferred).toBe(2.15);
    expect(balanceBudget(apres)).toBe(balanceBudget(avant) + 2.15);
  });

  it("une Balance négative qui s'arrondit à 0,00 $ revient comme une Balance nulle", () => {
    const avant = avecVoyage({ withdrawal: 0, contribution: 10, entries: [achatCAD("a", 10.004)] });
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    expect(apres.archived[0]).toMatchObject({ outcome: "revenue", transferred: 0 });
    expect(Object.is(apres.archived[0].transferred, 0)).toBe(true);
  });

  it("Voyage migré type : Balance identique avant et après, retournée au Budget courant", () => {
    const v1 = {
      start: "2026-11-20", end: "2026-12-14", initialBudget: 600, local: "CAD", foreign: "USD",
      rate: { value: 0.7134, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
      entries: [
        { id: "6f1c2b9e", kind: "purchase", amount: 24.5, currency: "CAD", rate: 0.7151, note: "Jeu vidéo", date: "2026-11-02T19:03:44.512Z" },
        { id: "a3d9e7f0", kind: "purchase", amount: 12.75, currency: "USD", rate: 0.7142, note: "", date: "2026-11-22T13:15:00.000Z" },
        { id: "c8b4a2e1", kind: "topup", amount: 50, currency: "CAD", rate: 0.7139, note: "Grand-maman", date: "2026-11-25T09:30:00.000Z" },
        { id: "d1", kind: "purchase", amount: 430, currency: "USD", rate: 0.7201, note: "Hôtel", date: "2026-11-26T09:30:00.000Z" },
      ],
    };
    const lu = lire(v1);
    if (!lu.ok) throw new Error("lecture");
    const avant = lu.etat;
    const balanceAvant = balanceVoyage(avant.trip!);
    expect(balanceAvant).toBeGreaterThan(0);
    expect(balanceAvant).toBeLessThan(20);
    expect(balanceBudget(avant)).toBe(0);
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT });
    const archive = apres.archived[0];
    expect(archive.name).toBe("Voyage USD");
    expect(archive.entries).toEqual(avant.trip!.entries);
    expect(balanceVoyage(archive)).toBe(balanceAvant);
    expect(archive.transferred).toBe(auCentime(balanceAvant));
    expect(balanceBudget(apres)).toBe(archive.transferred);
    expect(aDesDonnees(apres)).toBe(true);
    const affiche = (n: number) => new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n);
    expect(affiche(balanceBudget(apres))).toBe(affiche(balanceAvant));
    // L'état terminé se relit tel quel (rien ne serait refusé à l'écriture).
    const relu = lire(JSON.parse(JSON.stringify(apres)));
    expect(relu.ok && relu.etat).toEqual(apres);
  });

  it("ne touche pas à l'état reçu, et partage ce qui n'a pas changé", () => {
    const avant: EtatV2 = {
      ...avecVoyage({ entries: [achatCAD("a", 112.4)] }),
      archived: [{ ...voyage({ id: "vieux", name: "Boston" }), archivedAt: "2026-08-01T12:00:00.000Z", outcome: "revenue", transferred: 5 }],
    };
    const copie = figer(avant);
    const apres = terminerVoyage(avant, { maintenant: MAINTENANT, sort: "deficit-reporte" });
    expect(avant).toEqual(copie);
    expect(apres).not.toBe(avant);
    expect(apres.budget).toBe(avant.budget);
    expect(apres.archived).not.toBe(avant.archived);
    expect(apres.archived[0]).toBe(avant.archived[0]);
    expect(apres.archived.map((a) => a.id)).toEqual(["vieux", "t"]); // dans l'ordre d'archivage
  });
});

describe("auCentime", () => {
  // Intl affiche « -0,00 $ » pour −0,004 : auCentime rend 0, affiché « 0,00 $ ».
  const affiche = (n: number) =>
    new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n).replace(/^-(?=0,00)/, "");
  it("arrondit comme l'affichage (1.005 → 1.01, demi loin de zéro)", () => {
    for (const n of [0, 2.345, -2.345, 1.005, -1.005, 8.005, 0.004, -0.004, 0.005, -0.005, 17.852142, 1e6 + 0.125]) {
      expect(affiche(auCentime(n))).toBe(affiche(n));
    }
    let x = 12345;
    for (let i = 0; i < 2000; i++) {
      x = (x * 16807) % 2147483647;
      const n = ((x / 2147483647) - 0.5) * 2000;
      expect(affiche(auCentime(n))).toBe(affiche(n));
    }
  });
  it("1.005 → 1.01 et −1.005 → −1.01, comme à l'affichage", () => {
    expect(auCentime(1.005)).toBe(1.01);
    expect(auCentime(-1.005)).toBe(-1.01);
    expect(auCentime(17.852142)).toBe(17.85);
  });
  it("ne rend jamais −0", () => {
    expect(Object.is(auCentime(-0.001), 0)).toBe(true);
    expect(Object.is(auCentime(-0), 0)).toBe(true);
  });
});
