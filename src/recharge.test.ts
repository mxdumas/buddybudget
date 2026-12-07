// BUD.19 : une Recharge de Voyage puisée dans le Budget courant, et son
// Transfert « Recharge du voyage ».

import { describe, expect, it } from "vitest";
import { bilanArchive } from "./archives";
import { auCentimeSur } from "./argent";
import { balanceVoyage, enCAD, summarize } from "./budget";
import { balanceApresRecharge, balanceBudget, balanceHorsRecharge, lignesBudget, transferts } from "./courant";
import { etatVide, lire, type EtatV2 } from "./format";
import {
  ajouterEntreeBudget,
  ajouterEntreeVoyage,
  auCentime,
  balanceDeFin,
  creerVoyage,
  modifierEntreeVoyage,
  modifierTaux,
  supprimerEntreeVoyage,
  terminerVoyage,
} from "./operations";

/** Budget courant à 500 $ ; Voyage actif à New York, 1 CAD = 0,72 USD, sans prélèvement. */
const base = (): EtatV2 => ({
  ...etatVide(),
  budget: { startBalance: 500, entries: [] },
  trip: {
    id: "ny",
    name: "New York",
    start: "2027-03-01",
    end: "2027-03-10",
    foreign: "USD",
    rate: { value: 0.72, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    withdrawal: 0,
    contribution: 100,
    createdAt: "2026-12-01T15:00:00.000Z",
    entries: [
      { id: "a", kind: "purchase", amount: 10, currency: "USD", rate: 0.7, note: "", date: "2027-03-02T17:00:00.000Z" },
    ],
  },
});

const JOUR = "2027-03-03T17:00:00.000Z";
const rechargeUSD = { id: "r", kind: "topup" as const, amount: 36, currency: "USD" as const, note: "Papa", date: JOUR, source: "budget" as const };

const figer = (e: EtatV2) => JSON.parse(JSON.stringify(e));
const recharges = (e: EtatV2) => transferts(e).filter((t) => t.mouvement === "recharge");

describe("ajouterEntreeVoyage : Recharge du Budget courant", () => {
  it("en devise étrangère : Transfert « Recharge du voyage » en CAD au Taux de la Recharge, daté de la Recharge, négatif", () => {
    const avant = base();
    const copie = figer(avant);
    const apres = ajouterEntreeVoyage(avant, rechargeUSD);
    expect(avant).toEqual(copie);
    expect(apres.trip!.entries.at(-1)).toEqual({ ...rechargeUSD, rate: 0.72 });
    // 36 USD ÷ 0,72 = 50 $
    expect(recharges(apres)).toEqual([
      { voyageId: "ny", voyageNom: "New York", archive: false, mouvement: "recharge", montant: -50, date: JOUR, entreeId: "r" },
    ]);
    expect(balanceBudget(apres)).toBe(450);
    expect(balanceVoyage(apres.trip!)).toBeCloseTo(100 + 50 - 10 / 0.7, 10);
    expect(apres.budget).toBe(avant.budget);
    expect(apres.archived).toBe(avant.archived);
  });

  it("en CAD : le même montant", () => {
    const apres = ajouterEntreeVoyage(base(), { ...rechargeUSD, amount: 25.5, currency: "CAD" });
    expect(recharges(apres).map((t) => t.montant)).toEqual([-25.5]);
    expect(balanceBudget(apres)).toBe(474.5);
  });

  it("le Transfert est arrondi au centime, comme il s'affiche : le Budget courant reste au centime", () => {
    // 10 USD ÷ 0,72 = 13,888… $ → 13,89 $
    const apres = ajouterEntreeVoyage(base(), { ...rechargeUSD, amount: 10 });
    expect(recharges(apres)[0].montant).toBe(-13.89);
    expect(balanceBudget(apres)).toBe(486.11);
  });

  it("sans source : extérieur, aucun Transfert", () => {
    const { source: _, ...sansSource } = rechargeUSD;
    const apres = ajouterEntreeVoyage(base(), sansSource);
    expect(apres.trip!.entries.at(-1)!.source).toBe("exterieur");
    expect(recharges(apres)).toEqual([]);
    expect(balanceBudget(apres)).toBe(500);
  });

  it("puiser plus que la Balance du Budget courant est permis (elle devient négative)", () => {
    const apres = ajouterEntreeVoyage(base(), { ...rechargeUSD, amount: 720 });
    expect(balanceBudget(apres)).toBe(-500);
  });

  it("un Achat n'a jamais de source", () => {
    const achat = { id: "n", kind: "purchase" as const, amount: 4, currency: "USD" as const, note: "", date: JOUR };
    expect(ajouterEntreeVoyage(base(), achat).trip!.entries.at(-1)).not.toHaveProperty("source");
    expect(() => ajouterEntreeVoyage(base(), { ...achat, source: "budget" })).toThrow(/Achat/);
    expect(() => ajouterEntreeVoyage(base(), { ...achat, source: "exterieur" })).toThrow(/Achat/);
  });

  it("refuse une source inconnue", () => {
    expect(() => ajouterEntreeVoyage(base(), { ...rechargeUSD, source: "banque" as never })).toThrow(/source/i);
  });
});

describe("modifierEntreeVoyage : le Transfert suit la Recharge", () => {
  const avecRecharge = () => ajouterEntreeVoyage(base(), rechargeUSD);
  const saisie = { amount: 36, currency: "USD" as const, note: "Papa", date: JOUR };

  it("montant : le Transfert suit, au Taux figé de la Recharge", () => {
    const e = modifierTaux(avecRecharge(), { value: 0.9, manual: true, maintenant: new Date("2027-03-04T12:00:00Z") });
    const apres = modifierEntreeVoyage(e, "r", { ...saisie, amount: 72 });
    expect(apres.trip!.entries.find((x) => x.id === "r")!.rate).toBe(0.72);
    expect(recharges(apres).map((t) => t.montant)).toEqual([-100]);
    expect(balanceBudget(apres)).toBe(400);
  });

  it("date : le Transfert prend la nouvelle date", () => {
    const apres = modifierEntreeVoyage(avecRecharge(), "r", { ...saisie, date: "2027-03-05T17:00:00.000Z" });
    expect(recharges(apres)[0].date).toBe("2027-03-05T17:00:00.000Z");
  });

  it("devise : le Taux figé de la Recharge reste, le montant CAD se recalcule avec lui", () => {
    // 36 USD ÷ 0,72 = 50 $ → 36 CAD = 36 $ ; le Taux courant (0,9) n'y est pour rien.
    const e = modifierTaux(avecRecharge(), { value: 0.9, manual: true, maintenant: new Date("2027-03-04T12:00:00Z") });
    const enCAD = modifierEntreeVoyage(e, "r", { ...saisie, currency: "CAD" });
    expect(enCAD.trip!.entries.find((x) => x.id === "r")).toMatchObject({ currency: "CAD", rate: 0.72, source: "budget" });
    expect(recharges(enCAD).map((t) => t.montant)).toEqual([-36]);
    const retour = modifierEntreeVoyage(enCAD, "r", { ...saisie, currency: "USD" });
    expect(recharges(retour).map((t) => t.montant)).toEqual([-50]);
  });

  it("source → Extérieur : le Transfert disparaît ; → Budget courant : il revient", () => {
    const avant = avecRecharge();
    const copie = figer(avant);
    const exterieur = modifierEntreeVoyage(avant, "r", { ...saisie, source: "exterieur" });
    expect(avant).toEqual(copie);
    expect(exterieur.trip!.entries.find((x) => x.id === "r")!.source).toBe("exterieur");
    expect(recharges(exterieur)).toEqual([]);
    expect(balanceBudget(exterieur)).toBe(500);
    // La Balance du Voyage ne dépend pas de la source.
    expect(balanceVoyage(exterieur.trip!)).toBe(balanceVoyage(avant.trip!));

    const budget = modifierEntreeVoyage(exterieur, "r", { ...saisie, source: "budget" });
    expect(recharges(budget).map((t) => t.montant)).toEqual([-50]);
    expect(balanceBudget(budget)).toBe(450);
  });

  it("sans source dans la saisie : la source reste", () => {
    const apres = modifierEntreeVoyage(avecRecharge(), "r", { ...saisie, amount: 72 });
    expect(apres.trip!.entries.find((x) => x.id === "r")!.source).toBe("budget");
  });

  it("un Achat ne prend pas de source", () => {
    const achat = { amount: 5, currency: "USD" as const, note: "", date: JOUR };
    expect(modifierEntreeVoyage(base(), "a", achat).trip!.entries[0]).not.toHaveProperty("source");
    expect(() => modifierEntreeVoyage(base(), "a", { ...achat, source: "budget" })).toThrow(/Achat/);
  });

  it("ne touche que la Recharge modifiée", () => {
    const avant = avecRecharge();
    const apres = modifierEntreeVoyage(avant, "r", { ...saisie, source: "exterieur" });
    expect(apres.trip!.entries[0]).toBe(avant.trip!.entries[0]);
    expect(apres.budget).toBe(avant.budget);
  });
});

describe("supprimerEntreeVoyage : le Transfert disparaît avec la Recharge", () => {
  it("la Balance du Budget courant revient", () => {
    const avec = ajouterEntreeVoyage(base(), rechargeUSD);
    const apres = supprimerEntreeVoyage(avec, "r");
    expect(recharges(apres)).toEqual([]);
    expect(balanceBudget(apres)).toBe(500);
  });
});

describe("relecture", () => {
  it("une Recharge du Budget courant se relit telle quelle par `lire`", () => {
    const apres = modifierEntreeVoyage(ajouterEntreeVoyage(base(), rechargeUSD), "r", {
      amount: 18,
      currency: "USD",
      note: "Papa",
      date: JOUR,
    });
    const relu = lire(JSON.parse(JSON.stringify(apres)));
    expect(relu.ok && relu.etat).toEqual(apres);
    expect(relu.ok && balanceBudget(relu.etat)).toBe(475);
  });
});

describe("balanceHorsRecharge / balanceApresRecharge (le formulaire de Recharge)", () => {
  it("nouvelle Recharge : Balance d'aujourd'hui, puis moins le montant au Taux courant", () => {
    const e = base();
    expect(balanceHorsRecharge(e)).toBe(500);
    expect(balanceApresRecharge(e, { amount: 36, currency: "USD" })).toBe(450);
    expect(balanceApresRecharge(e, { amount: 20, currency: "CAD" })).toBe(480);
  });

  it("Recharge existante puisée dans le Budget : sans son propre Transfert, au Taux figé", () => {
    const e = modifierTaux(ajouterEntreeVoyage(base(), rechargeUSD), { value: 0.9, manual: true, maintenant: new Date("2027-03-04T12:00:00Z") });
    expect(balanceBudget(e)).toBe(450);
    expect(balanceHorsRecharge(e, "r")).toBe(500);
    expect(balanceApresRecharge(e, { amount: 72, currency: "USD", entreeId: "r" })).toBe(400);
  });

  it("Recharge existante extérieure : la Balance d'aujourd'hui", () => {
    const e = ajouterEntreeVoyage(base(), { ...rechargeUSD, source: "exterieur" });
    expect(balanceHorsRecharge(e, "r")).toBe(500);
    expect(balanceApresRecharge(e, { amount: 36, currency: "USD", entreeId: "r" })).toBe(450);
  });

  it("un montant illisible rend NaN (l'écran n'affiche rien)", () => {
    expect(balanceApresRecharge(base(), { amount: Number.NaN, currency: "USD" })).toBeNaN();
  });
});

describe("de bout en bout : prélèvement, Recharge du Budget en devise étrangère, Achats, fin", () => {
  it("la Balance du Budget courant finale est exacte au centime", () => {
    let e: EtatV2 = { ...etatVide(), budget: { startBalance: 1000, entries: [] } };
    e = creerVoyage(e, {
      id: "ny",
      nom: "New York",
      start: "2027-03-01",
      end: "2027-03-10",
      foreign: "USD",
      prelevement: 300,
      apport: 50,
      rate: { value: 0.72, manual: false },
      maintenant: new Date("2027-02-20T15:00:00Z"),
    });
    expect(balanceBudget(e)).toBe(700);
    e = ajouterEntreeBudget(e, { id: "b1", kind: "purchase", amount: 20, note: "Livre", date: "2027-03-01T17:00:00.000Z" });
    // 50 USD ÷ 0,72 = 69,444… $ : le Transfert vaut 69,44 $.
    e = ajouterEntreeVoyage(e, { id: "r1", kind: "topup", amount: 50, currency: "USD", note: "", date: "2027-03-04T17:00:00.000Z", source: "budget" });
    e = ajouterEntreeVoyage(e, { id: "r2", kind: "topup", amount: 30, currency: "CAD", note: "Mamie", date: "2027-03-04T17:00:00.000Z" });
    e = ajouterEntreeVoyage(e, { id: "p1", kind: "purchase", amount: 120, currency: "USD", note: "", date: "2027-03-05T17:00:00.000Z" });
    e = ajouterEntreeVoyage(e, { id: "p2", kind: "purchase", amount: 45.5, currency: "CAD", note: "", date: "2027-03-06T17:00:00.000Z" });
    e = modifierTaux(e, { value: 0.7, manual: true, maintenant: new Date("2027-03-06T18:00:00Z") });
    e = ajouterEntreeVoyage(e, { id: "p3", kind: "purchase", amount: 10, currency: "USD", note: "", date: "2027-03-07T17:00:00.000Z" });
    expect(balanceBudget(e)).toBeCloseTo(1000 - 300 - 20 - 69.44, 10);

    // La Recharge puisée dans le Budget compte dans la Balance du Voyage pour
    // ce qui a quitté le Budget (69,44 $) :
    // 350 + 69,44 + 30 − 120/0,72 − 45,5 − 10/0,7 = 222,987… → 222,99 $.
    expect(balanceDeFin(e)).toBe(222.99);
    const fin = terminerVoyage(e, { maintenant: new Date("2027-03-10T20:00:00Z") });

    // Le Budget courant voit −Prélèvement, −Recharge du voyage, puis +Retour.
    const mouvements = lignesBudget(fin)
      .filter((l) => l.type === "transfert")
      .map((l) => (l.type === "transfert" ? [l.transfert.mouvement, l.transfert.montant] : null));
    expect(mouvements).toEqual([
      ["retour", 222.99],
      ["recharge", -69.44],
      ["prelevement", -300],
    ]);
    // 1000 − 20 − 300 − 69,44 + 222,99 = 833,55
    const finale = balanceBudget(fin);
    expect(Math.abs(finale - 833.55)).toBeLessThan(1e-9);
    expect(auCentime(finale)).toBe(833.55);

    // Archivé : ses Transferts ne bougent plus, et l'état se relit tel quel.
    expect(recharges(fin)).toMatchObject([{ archive: true, montant: -69.44, entreeId: "r1" }]);
    const relu = lire(JSON.parse(JSON.stringify(fin)));
    expect(relu.ok && balanceBudget(relu.etat)).toBe(finale);
  });
});

describe("conservation exacte : le Voyage compte ce qui a quitté le Budget courant", () => {
  it("6 Recharges de 100 EUR au Taux 0,7 puisées dans le Budget, fin : Budget courant exactement 1000,00 $", () => {
    let e: EtatV2 = {
      ...etatVide(),
      budget: { startBalance: 1000, entries: [] },
      trip: { ...base().trip!, foreign: "EUR", rate: { value: 0.7, fetchedAt: "2026-01-01T00:00:00Z", manual: false }, withdrawal: 0, contribution: 0, entries: [] },
    };
    for (let i = 0; i < 6; i++)
      e = ajouterEntreeVoyage(e, { id: `r${i}`, kind: "topup", amount: 100, currency: "EUR", note: "", date: JOUR, source: "budget" });
    // 100 / 0,7 = 142,857… → 142,86 $ chacune.
    expect(recharges(e).map((t) => t.montant)).toEqual(Array(6).fill(-142.86));
    expect(balanceVoyage(e.trip!)).toBeCloseTo(857.16, 10);
    const fin = terminerVoyage(e, { maintenant: new Date("2027-03-10T20:00:00Z") });
    expect(fin.archived[0].transferred).toBe(857.16);
    expect(Math.abs(balanceBudget(fin) - 1000)).toBeLessThan(1e-9);
    expect(auCentimeSur(balanceBudget(fin))).toBe(1000);
  });

  it("seules les Recharges du Budget courant sont arrondies ; les extérieures et les Achats ne le sont pas", () => {
    const r = { amount: 100, currency: "EUR" as const, rate: 0.7 };
    expect(enCAD({ ...r, kind: "topup", source: "budget" })).toBe(142.86);
    expect(enCAD({ ...r, kind: "topup", source: "exterieur" })).toBe(100 / 0.7);
    expect(enCAD({ ...r, kind: "purchase" })).toBe(100 / 0.7);
  });

  it("Budget/jour prévu et bilan d'archive comptent la même Σ Recharges", () => {
    const e = ajouterEntreeVoyage(base(), { ...rechargeUSD, amount: 10 }); // 13,89 $
    const s = summarize(e.trip!, "2027-02-01");
    expect(s.plannedPerDayLocal).toBeCloseTo((100 + 13.89) / 10, 10);
    const fin = terminerVoyage(e, { maintenant: new Date("2027-03-10T20:00:00Z") });
    const bilan = bilanArchive(fin.archived[0]);
    expect(bilan.recharges).toBe(13.89);
    expect(bilan.balanceFinale).toBe(fin.archived[0].transferred);
    expect(auCentimeSur(bilan.budgetInitial + bilan.recharges - bilan.achats)).toBe(bilan.balanceFinale);
  });
});

describe("lectures dérivées : jamais d'erreur, même sur une donnée abîmée", () => {
  /** Une Recharge du Budget courant à Taux 0, que `lire` accepte. */
  const abime = () => {
    const brut = JSON.parse(JSON.stringify(ajouterEntreeVoyage(base(), rechargeUSD)));
    brut.trip.entries[1].rate = 0;
    const relu = lire(brut);
    if (!relu.ok) throw new Error("lire refuse la donnée");
    return relu.etat;
  };

  it("Taux 0 : transferts, balanceBudget, balanceVoyage, lignesBudget ne lèvent pas", () => {
    const e = abime();
    expect(() => transferts(e)).not.toThrow();
    expect(recharges(e)[0].montant).toBe(Number.NEGATIVE_INFINITY);
    expect(balanceBudget(e)).toBe(Number.NEGATIVE_INFINITY);
    expect(balanceVoyage(e.trip!)).toBe(Number.POSITIVE_INFINITY);
    expect(() => lignesBudget(e)).not.toThrow();
    expect(() => balanceHorsRecharge(e, "r")).not.toThrow();
  });

  it("Taux 0 dans un Voyage archivé : bilanArchive ne lève pas", () => {
    const e = abime();
    const archive = { ...e.trip!, archivedAt: "2027-03-10T20:00:00.000Z", outcome: "revenue" as const, transferred: 0 };
    expect(() => bilanArchive(archive)).not.toThrow();
    expect(() => balanceBudget({ ...e, trip: null, archived: [archive] })).not.toThrow();
  });

  it("balanceApresRecharge rend NaN sans lever : pas de Voyage actif, devise hors du Voyage, débordement, Taux 0", () => {
    expect(balanceApresRecharge(etatVide(), { amount: 10, currency: "CAD" })).toBeNaN();
    expect(balanceApresRecharge(base(), { amount: 10, currency: "EUR" })).toBeNaN();
    expect(balanceApresRecharge(base(), { amount: Number.MAX_VALUE, currency: "USD" })).toBeNaN();
    expect(balanceApresRecharge(abime(), { amount: 10, currency: "USD", entreeId: "r" })).toBeNaN();
    expect(balanceApresRecharge(abime(), { amount: 10, currency: "CAD" })).toBeNaN();
  });
});

describe("immutabilité (structuredClone)", () => {
  it("ajout et modification avec source ne touchent pas l'état reçu", () => {
    const e0 = base();
    const avant0 = structuredClone(e0);
    const e1 = ajouterEntreeVoyage(e0, rechargeUSD);
    expect(e0).toEqual(avant0);
    const avant1 = structuredClone(e1);
    modifierEntreeVoyage(e1, "r", { amount: 72, currency: "CAD", note: "x", date: "2027-03-05T17:00:00.000Z", source: "exterieur" });
    expect(e1).toEqual(avant1);
    const e2 = modifierEntreeVoyage(e1, "r", { amount: 72, currency: "USD", note: "", date: JOUR, source: "exterieur" });
    const avant2 = structuredClone(e2);
    modifierEntreeVoyage(e2, "r", { amount: 1, currency: "USD", note: "", date: JOUR, source: "budget" });
    expect(e2).toEqual(avant2);
  });
});
