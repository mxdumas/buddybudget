import { describe, expect, it } from "vitest";
import { archivesRecentes, bilanArchive } from "./archives";
import { balanceBudget } from "./courant";
import { etatVide, type EtatV2, type Voyage, type VoyageArchive } from "./format";
import { terminerVoyage, type SortDeficit } from "./operations";

/**
 * Un Voyage en EUR : entrées en devise étrangère à des Taux différents, en
 * CAD, et des Recharges des deux sources.
 *   Budget initial : 100 + 200 = 300
 *   Recharges : 40 CAD (extérieur) + 33 EUR / 0,66 = 50 (budget) → 90
 *   Achats : 50 EUR / 0,5 = 100 ; 66 EUR / 0,66 = 100 ; 12,34 CAD → 212,34
 *   Balance : 300 + 90 − 212,34 = 177,66
 */
const voyage = (over: Partial<Voyage> = {}): Voyage => ({
  id: "v",
  name: "Paris",
  start: "2026-07-01",
  end: "2026-07-10",
  foreign: "EUR",
  rate: { value: 0.7, fetchedAt: "2026-07-10T12:00:00.000Z", manual: false },
  withdrawal: 100,
  contribution: 200,
  createdAt: "2026-06-20T16:00:00.000Z",
  entries: [
    { id: "a1", kind: "purchase", amount: 50, currency: "EUR", rate: 0.5, note: "Musée", date: "2026-07-02T10:00:00.000Z" },
    { id: "r1", kind: "topup", amount: 40, currency: "CAD", rate: 0.5, note: "Mamie", date: "2026-07-03T10:00:00.000Z", source: "exterieur" },
    { id: "a2", kind: "purchase", amount: 66, currency: "EUR", rate: 0.66, note: "", date: "2026-07-04T10:00:00.000Z" },
    { id: "r2", kind: "topup", amount: 33, currency: "EUR", rate: 0.66, note: "", date: "2026-07-05T10:00:00.000Z", source: "budget" },
    { id: "a3", kind: "purchase", amount: 12.34, currency: "CAD", rate: 0.66, note: "Souvenir", date: "2026-07-06T10:00:00.000Z" },
  ],
  ...over,
});

const FIN = new Date("2026-07-11T15:00:00.000Z");

/** Archive le Voyage par le vrai flux (`terminerVoyage`). */
function archiver(v: Voyage, sort?: SortDeficit): { etat: EtatV2; archive: VoyageArchive } {
  const etat = terminerVoyage({ ...etatVide(), trip: v }, { maintenant: FIN, sort });
  return { etat, archive: etat.archived[0] };
}

describe("bilanArchive", () => {
  it("donne Budget initial, Σ Recharges, Σ Achats et Balance finale en CAD, au Taux propre de chaque entrée", () => {
    const { archive } = archiver(voyage());
    const b = bilanArchive(archive);
    expect(b.budgetInitial).toBe(300);
    expect(b.recharges).toBeCloseTo(90, 10);
    expect(b.achats).toBeCloseTo(212.34, 10);
    expect(b.balanceFinale).toBe(177.66);
    expect(b.outcome).toBe("revenue");
    expect(b.transferred).toBe(177.66);
    expect(b.nombreEntrees).toBe(5);
  });

  it("ignore le Taux courant du Voyage (jamais reconverti au Taux du jour)", () => {
    const { archive } = archiver(voyage());
    const autreTaux = { ...archive, rate: { ...archive.rate, value: 3 } };
    expect(bilanArchive(autreTaux)).toEqual(bilanArchive(archive));
  });

  it("revenue : Balance finale = transferred, et c'est ce qui est revenu au Budget courant", () => {
    const { etat, archive } = archiver(voyage());
    const b = bilanArchive(archive);
    expect(b.balanceFinale).toBe(archive.transferred);
    // Budget courant : − prélèvement − Recharge puisée + retour.
    expect(balanceBudget(etat)).toBeCloseTo(-100 - 50 + 177.66, 10);
  });

  it("deficit-reporte : Balance finale négative = transferred", () => {
    const v = voyage({
      entries: [...voyage().entries, { id: "a4", kind: "purchase", amount: 250, currency: "EUR", rate: 0.625, note: "", date: "2026-07-07T10:00:00.000Z" }],
    }); // 177,66 − 400 = −222,34
    const { archive } = archiver(v, "deficit-reporte");
    const b = bilanArchive(archive);
    expect(b.outcome).toBe("deficit-reporte");
    expect(b.balanceFinale).toBe(-222.34);
    expect(b.balanceFinale).toBe(archive.transferred);
  });

  it("deficit-laisse : Balance finale négative, rien de transféré", () => {
    const v = voyage({ withdrawal: 0, contribution: 10, entries: [voyage().entries[0]] }); // 10 − 100 = −90
    const { archive } = archiver(v, "deficit-laisse");
    const b = bilanArchive(archive);
    expect(b.outcome).toBe("deficit-laisse");
    expect(b.balanceFinale).toBe(-90);
    expect(b.transferred).toBe(0);
  });

  it("Balance finale arrondie au centime : −0,004 $ donne 0, pas −0 (cohérente avec transferred)", () => {
    const v = voyage({
      withdrawal: 0,
      contribution: 10,
      entries: [{ id: "a", kind: "purchase", amount: 10.004, currency: "CAD", rate: 0.7, note: "", date: "2026-07-02T10:00:00.000Z" }],
    });
    const { archive } = archiver(v);
    const b = bilanArchive(archive);
    expect(archive.outcome).toBe("revenue");
    expect(Object.is(b.balanceFinale, 0)).toBe(true);
    expect(b.balanceFinale).toBe(archive.transferred);
  });

  it("Voyage sans entrée : Balance finale = Budget initial", () => {
    const { archive } = archiver(voyage({ entries: [] }));
    expect(bilanArchive(archive)).toMatchObject({ recharges: 0, achats: 0, balanceFinale: 300, nombreEntrees: 0 });
  });
});

describe("archivesRecentes", () => {
  const a = (id: string, archivedAt: string): VoyageArchive => ({
    ...voyage({ id, entries: [] }),
    archivedAt,
    outcome: "revenue",
    transferred: 300,
  });

  it("trie du plus récent au plus ancien, sur l'instant (pas sur la chaîne)", () => {
    const liste = [
      a("1", "2026-03-01T12:00:00.000Z"),
      a("2", "2026-05-01T04:00:00.000Z"),
      // 04:30 UTC, plus récent que « 2 », mais sa chaîne se trie avant.
      a("3", "2026-04-30T23:30:00-05:00"),
      a("4", "2026-04-15T12:00:00.000Z"),
    ];
    expect(archivesRecentes(liste).map((x) => x.id)).toEqual(["3", "2", "4", "1"]);
  });

  it("à instant égal, le dernier archivé d'abord ; ne touche pas la liste reçue", () => {
    const liste = [a("1", "2026-03-01T12:00:00.000Z"), a("2", "2026-03-01T12:00:00.000Z")];
    expect(archivesRecentes(liste).map((x) => x.id)).toEqual(["2", "1"]);
    expect(liste.map((x) => x.id)).toEqual(["1", "2"]);
  });
});
