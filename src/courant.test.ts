import { describe, expect, it } from "vitest";
import { aDesDonnees, balanceBudget, lignesBudget, transferts } from "./courant";
import { etatVide, type EtatV2, type Voyage, type VoyageArchive } from "./format";

const voyage = (over: Partial<Voyage> = {}): Voyage => ({
  id: "t1",
  name: "Paris",
  start: "2027-03-01",
  end: "2027-03-10",
  foreign: "EUR",
  rate: { value: 0.5, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
  withdrawal: 0,
  contribution: 0,
  createdAt: "2026-12-05T17:00:00.000Z",
  entries: [],
  ...over,
});

const archive = (over: Partial<VoyageArchive> = {}): VoyageArchive => ({
  ...voyage({ id: "a1", name: "Boston" }),
  archivedAt: "2026-08-03T08:00:00.000Z",
  outcome: "revenue",
  transferred: 0,
  ...over,
});

const etat = (over: Partial<EtatV2> = {}): EtatV2 => ({ ...etatVide(), ...over });

describe("balanceBudget", () => {
  it("vaut le Solde de départ sans rien d'autre", () => {
    expect(balanceBudget(etat())).toBe(0);
    expect(balanceBudget(etat({ budget: { startBalance: -30, entries: [] } }))).toBe(-30);
  });

  it("Solde de départ + Recharges − Achats", () => {
    const e = etat({
      budget: {
        startBalance: 100,
        entries: [
          { id: "1", kind: "purchase", amount: 15.5, note: "", date: "2026-12-01T17:00:00.000Z" },
          { id: "2", kind: "topup", amount: 20, note: "", date: "2026-12-02T17:00:00.000Z" },
        ],
      },
    });
    expect(balanceBudget(e)).toBe(104.5);
  });

  it("ajoute les Transferts : prélèvement et Recharge du voyage négatifs, retour positif, déficit reporté négatif", () => {
    const e = etat({
      budget: { startBalance: 1000, entries: [] },
      trip: voyage({
        withdrawal: 200,
        entries: [
          { id: "r", kind: "topup", amount: 10, currency: "EUR", rate: 0.5, note: "", date: "2027-03-02T17:00:00.000Z", source: "budget" },
          { id: "s", kind: "topup", amount: 99, currency: "CAD", rate: 0.5, note: "", date: "2027-03-02T17:00:00.000Z", source: "exterieur" },
        ],
      }),
      archived: [
        archive({ id: "a1", outcome: "revenue", transferred: 35 }),
        archive({ id: "a2", outcome: "deficit-reporte", transferred: -12, withdrawal: 50 }),
        archive({ id: "a3", outcome: "deficit-laisse", transferred: 0 }),
      ],
    });
    // 1000 − 200 − 10 / 0,5 + 35 − 12 − 50
    expect(balanceBudget(e)).toBe(753);
  });

  it("le Voyage migré de la v1 (prélèvement 0, Recharges extérieures) laisse la Balance à 0", () => {
    const e = etat({
      trip: voyage({
        contribution: 600,
        entries: [{ id: "r", kind: "topup", amount: 50, currency: "CAD", rate: 0.7, note: "", date: "2026-11-25T17:00:00.000Z", source: "exterieur" }],
      }),
    });
    expect(transferts(e)).toEqual([]);
    expect(balanceBudget(e)).toBe(0);
  });
});

describe("transferts", () => {
  it("dérive le prélèvement à la date de création, et la Recharge du voyage à sa date, en CAD au Taux de la Recharge", () => {
    const e = etat({
      trip: voyage({
        withdrawal: 200,
        entries: [
          { id: "r", kind: "topup", amount: 10, currency: "EUR", rate: 0.5, note: "", date: "2027-03-02T17:00:00.000Z", source: "budget" },
        ],
      }),
    });
    expect(transferts(e)).toEqual([
      { voyageId: "t1", voyageNom: "Paris", archive: false, mouvement: "prelevement", montant: -200, date: "2026-12-05T17:00:00.000Z" },
      { voyageId: "t1", voyageNom: "Paris", archive: false, mouvement: "recharge", montant: -20, date: "2027-03-02T17:00:00.000Z", entreeId: "r" },
    ]);
  });

  it("aucun Transfert pour un prélèvement nul", () => {
    expect(transferts(etat({ trip: voyage({ withdrawal: 0 }) }))).toEqual([]);
  });

  it("un Voyage archivé donne son retour ou son déficit reporté à la date d'archivage, rien pour un déficit laissé", () => {
    const e = etat({
      archived: [
        archive({ id: "a1", name: "A", outcome: "revenue", transferred: 0 }),
        archive({ id: "a2", name: "B", outcome: "deficit-reporte", transferred: -12 }),
        archive({ id: "a3", name: "C", outcome: "deficit-laisse", transferred: 0 }),
      ],
    });
    expect(transferts(e)).toEqual([
      { voyageId: "a1", voyageNom: "A", archive: true, mouvement: "retour", montant: 0, date: "2026-08-03T08:00:00.000Z" },
      { voyageId: "a2", voyageNom: "B", archive: true, mouvement: "deficit", montant: -12, date: "2026-08-03T08:00:00.000Z" },
    ]);
  });
});

describe("lignesBudget", () => {
  it("mêle entrées et Transferts, du plus récent au plus ancien", () => {
    const e = etat({
      budget: {
        startBalance: 0,
        entries: [
          { id: "1", kind: "purchase", amount: 1, note: "", date: "2026-12-01T17:00:00.000Z" },
          { id: "2", kind: "topup", amount: 2, note: "", date: "2026-12-10T10:00:00.000Z" },
        ],
      },
      trip: voyage({ withdrawal: 5, createdAt: "2026-12-05T09:00:00.000Z" }),
    });
    expect(lignesBudget(e).map((l) => (l.type === "entree" ? l.entree.id : l.transfert.mouvement))).toEqual([
      "2",
      "prelevement",
      "1",
    ]);
  });

  it("trie sur l'instant, pas sur la chaîne (décalage horaire)", () => {
    const e = etat({
      budget: {
        startBalance: 0,
        entries: [
          { id: "utc", kind: "purchase", amount: 1, note: "", date: "2026-12-05T10:00:00.000Z" },
          // 09 h à Montréal = 14 h UTC : plus récent, même si la chaîne est « plus petite ».
          { id: "montreal", kind: "purchase", amount: 1, note: "", date: "2026-12-05T09:00:00-05:00" },
        ],
      },
    });
    expect(lignesBudget(e).map((l) => l.type === "entree" && l.entree.id)).toEqual(["montreal", "utc"]);
  });
  it("à instant égal, la dernière saisie passe en premier (tri stable)", () => {
    const midi = "2026-12-07T17:00:00.000Z";
    const e = etat({
      budget: {
        startBalance: 0,
        entries: [
          { id: "1", kind: "purchase", amount: 1, note: "", date: midi },
          { id: "2", kind: "topup", amount: 1, note: "", date: "2026-12-01T17:00:00.000Z" },
          { id: "3", kind: "purchase", amount: 1, note: "", date: midi },
          { id: "4", kind: "purchase", amount: 1, note: "", date: midi },
        ],
      },
    });
    const ids = () => lignesBudget(e).map((l) => l.type === "entree" && l.entree.id);
    expect(ids()).toEqual(["4", "3", "1", "2"]);
    // Même résultat à chaque appel, et l'état n'est pas réordonné.
    expect(ids()).toEqual(["4", "3", "1", "2"]);
    expect(e.budget.entries.map((x) => x.id)).toEqual(["1", "2", "3", "4"]);
  });
});

describe("aDesDonnees (pour le Rappel)", () => {
  it("faux pour l'état vide", () => {
    expect(aDesDonnees(etatVide())).toBe(false);
  });

  it.each<[string, Partial<EtatV2>]>([
    ["un Voyage actif", { trip: voyage() }],
    ["un Voyage archivé", { archived: [archive()] }],
    ["une entrée", { budget: { startBalance: 0, entries: [{ id: "1", kind: "topup", amount: 1, note: "", date: "2026-12-01T17:00:00.000Z" }] } }],
    ["un Solde de départ non nul", { budget: { startBalance: -1, entries: [] } }],
  ])("vrai avec %s", (_, over) => {
    expect(aDesDonnees(etat(over))).toBe(true);
  });
});
