import { describe, expect, it } from "vitest";
import { balanceBudget } from "./courant";
import { etatVide, type EtatV2 } from "./format";
import { ajouterEntreeBudget, modifierEntreeBudget, modifierSoldeDepart, supprimerEntreeBudget } from "./operations";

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
