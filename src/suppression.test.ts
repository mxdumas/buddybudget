// BUD.20 : supprimer le Voyage actif, avec tous ses Transferts, sans l'archiver.

import { describe, expect, it } from "vitest";
import { balanceBudget, lignesBudget, transferts } from "./courant";
import { etatVide, lire, type EtatV2, type VoyageArchive } from "./format";
import {
  ajouterEntreeBudget,
  ajouterEntreeVoyage,
  creerVoyage,
  supprimerVoyage,
  terminerVoyage,
} from "./operations";

/** Un Voyage archivé (Boston) avec une Recharge du Budget courant : −50 puis +50 au retour. */
const boston: VoyageArchive = {
  id: "bo",
  name: "Boston",
  start: "2026-07-01",
  end: "2026-07-10",
  foreign: "USD",
  rate: { value: 0.7, fetchedAt: "2026-07-01T15:00:00.000Z", manual: false },
  withdrawal: 20,
  contribution: 0,
  createdAt: "2026-06-20T15:00:00.000Z",
  entries: [
    { id: "br", kind: "topup", amount: 35, currency: "USD", rate: 0.7, note: "", date: "2026-07-02T16:00:00.000Z", source: "budget" },
  ],
  archivedAt: "2026-07-11T16:00:00.000Z",
  outcome: "revenue",
  transferred: 70,
};

const base = (): EtatV2 => ({
  ...etatVide(),
  budget: {
    startBalance: 300,
    entries: [{ id: "a", kind: "purchase", amount: 12.34, note: "Ciné", date: "2026-11-01T17:00:00.000Z" }],
  },
  archived: [boston],
});

const MAINTENANT = new Date("2026-12-07T15:00:00.000Z");
const figer = (e: EtatV2) => JSON.parse(JSON.stringify(e));

/** Création avec prélèvement, Recharges (dont deux puisées dans le Budget courant) et Achats. */
function avecVoyage(avant: EtatV2): EtatV2 {
  let e = creerVoyage(avant, {
    id: "pa",
    nom: "Paris",
    start: "2027-03-01",
    end: "2027-03-10",
    foreign: "EUR",
    prelevement: 123.45,
    apport: 100,
    rate: { value: 0.6543, manual: false },
    maintenant: MAINTENANT,
  });
  const jour = "2027-03-02T17:00:00.000Z";
  e = ajouterEntreeVoyage(e, { id: "r1", kind: "topup", amount: 33.33, currency: "EUR", note: "", date: jour, source: "budget" });
  e = ajouterEntreeVoyage(e, { id: "r2", kind: "topup", amount: 40, currency: "CAD", note: "", date: jour, source: "budget" });
  e = ajouterEntreeVoyage(e, { id: "r3", kind: "topup", amount: 25, currency: "EUR", note: "Mamie", date: jour });
  e = ajouterEntreeVoyage(e, { id: "p1", kind: "purchase", amount: 17.89, currency: "EUR", note: "Musée", date: jour });
  e = ajouterEntreeVoyage(e, { id: "p2", kind: "purchase", amount: 9.99, currency: "CAD", note: "", date: jour });
  // Le Budget courant reste utilisable pendant le Voyage.
  e = ajouterEntreeBudget(e, { id: "b", kind: "topup", amount: 5, note: "", date: jour });
  return e;
}

describe("supprimerVoyage", () => {
  it("la Balance du Budget courant revient à ce qu'elle serait sans ce Voyage", () => {
    const avant = base();
    const balanceAvant = balanceBudget(avant);
    const avec = avecVoyage(avant);
    expect(balanceBudget(avec)).not.toBeCloseTo(balanceAvant + 5, 6);
    const apres = supprimerVoyage(avec);
    // Exactement l'état d'avant la création, plus l'entrée du Budget courant faite pendant le Voyage.
    expect(balanceBudget(apres)).toBe(balanceBudget(ajouterEntreeBudget(avant, avec.budget.entries[1])));
    expect(balanceBudget(apres)).toBeCloseTo(balanceAvant + 5, 10);
  });

  it("sans rien d'autre : retour exact à la Balance d'avant la création", () => {
    const avant = base();
    let e = creerVoyage(avant, {
      id: "pa", nom: "Paris", start: "2027-03-01", end: "2027-03-10", foreign: "EUR",
      prelevement: 0.1, apport: 0, rate: { value: 0.6543, manual: false }, maintenant: MAINTENANT,
    });
    e = ajouterEntreeVoyage(e, { id: "r", kind: "topup", amount: 0.2, currency: "EUR", note: "", date: "2027-03-02T17:00:00.000Z", source: "budget" });
    expect(balanceBudget(supprimerVoyage(e))).toBe(balanceBudget(avant));
  });

  it("le Voyage disparaît avec tous ses Transferts ; les Archives restent intactes", () => {
    const avec = avecVoyage(base());
    expect(transferts(avec).filter((t) => t.voyageId === "pa")).toHaveLength(3);
    const apres = supprimerVoyage(avec);
    expect(apres.trip).toBeNull();
    expect(transferts(apres).some((t) => t.voyageId === "pa")).toBe(false);
    expect(lignesBudget(apres).some((l) => l.type === "transfert" && l.transfert.voyageId === "pa")).toBe(false);
    // Il ne va pas dans les Archives : elles sont les mêmes, à l'identique.
    expect(apres.archived).toBe(avec.archived);
    expect(apres.archived).toEqual([boston]);
    expect(apres.budget).toBe(avec.budget);
    // Les Transferts du Voyage archivé ne bougent pas.
    expect(transferts(apres)).toEqual(transferts(avec).filter((t) => t.voyageId !== "pa"));
  });

  it("ne touche pas l'état reçu", () => {
    const avec = avecVoyage(base());
    const copie = figer(avec);
    supprimerVoyage(avec);
    expect(avec).toEqual(copie);
  });

  it("refuse sans Voyage actif, sans rien toucher", () => {
    const avant = base();
    const copie = figer(avant);
    expect(() => supprimerVoyage(avant)).toThrow(/Aucun Voyage actif/);
    expect(avant).toEqual(copie);
  });

  it("un Voyage terminé ne se supprime plus : il est archivé, et il n'y a plus de Voyage actif", () => {
    const fini = terminerVoyage(avecVoyage(base()), { maintenant: MAINTENANT });
    expect(() => supprimerVoyage(fini)).toThrow(/Aucun Voyage actif/);
    expect(fini.archived.map((a) => a.id)).toEqual(["bo", "pa"]);
  });

  it("l'état après suppression se relit tel quel", () => {
    const apres = supprimerVoyage(avecVoyage(base()));
    const relu = lire(JSON.parse(JSON.stringify(apres)));
    expect(relu.ok && relu.etat).toEqual(apres);
  });
});
