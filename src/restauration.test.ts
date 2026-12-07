import { afterEach, describe, expect, it, vi } from "vitest";
import { balanceVoyage } from "./budget";
import { etatVide, type EtatV2 } from "./format";
import { envelopper, fichierDeSauvegarde, serialiser } from "./sauvegarde";
import { lignesDuResume, preparerRestauration, resumer } from "./restauration";
import { charger, donneesStockees, restaurer } from "./storage";

const voyageV1 = {
  start: "2026-11-20",
  end: "2026-12-14",
  initialBudget: 600,
  local: "CAD",
  foreign: "USD",
  rate: { value: 0.7, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
  entries: [
    { id: "1", kind: "purchase", amount: 14, currency: "USD", rate: 0.7, note: "Musée", date: "2026-11-22T13:15:00.000Z" },
    { id: "2", kind: "topup", amount: 50, currency: "CAD", rate: 0.7, note: "", date: "2026-11-23T10:00:00.000Z" },
    { id: "3", kind: "purchase", amount: 30, currency: "CAD", rate: 0.7, note: "Repas", date: "2026-11-24T19:00:00.000Z" },
  ],
};

const etatV2 = (): EtatV2 => ({
  version: 2,
  budget: { startBalance: 100, entries: [{ id: "b", kind: "purchase", amount: 25, note: "", date: "2026-12-01" }] },
  trip: {
    id: "t",
    name: "Paris",
    start: "2026-11-20",
    end: "2027-01-04",
    foreign: "EUR",
    rate: { value: 0.66, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
    withdrawal: 40,
    contribution: 60,
    createdAt: "2026-11-01",
    entries: [{ id: "e", kind: "purchase", amount: 10, currency: "CAD", rate: 0.66, note: "", date: "2026-11-21" }],
  },
  archived: [
    {
      id: "a",
      name: "Boston",
      start: "2026-06-01",
      end: "2026-06-03",
      foreign: "USD",
      rate: { value: 0.73, fetchedAt: "2026-06-03T00:00:00.000Z", manual: false },
      withdrawal: 0,
      contribution: 20,
      createdAt: "2026-05-30",
      entries: [],
      archivedAt: "2026-06-04T10:00:00.000Z",
      outcome: "revenue",
      transferred: 20,
    },
  ],
});

const savedAt = "2026-12-07T15:04:05.678Z";
const fichier = (data: unknown) => serialiser(envelopper(data, new Date(savedAt)));
const enveloppe = (data: unknown) => JSON.stringify({ app: "buddybudget", savedAt, data });
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("preparerRestauration : refus sans rien toucher", () => {
  it.each([
    ["un JSON d'une autre app", JSON.stringify({ app: "travelspend", savedAt, data: null })],
    ["un JSON quelconque", JSON.stringify({ nom: "liste de courses" })],
    ["un état brut, sans enveloppe", JSON.stringify(voyageV1)],
    ["un texte qui n'est pas du JSON", "Bonjour"],
  ])("refuse %s comme étranger", (_, texte) => {
    expect(preparerRestauration(texte)).toEqual({
      ok: false,
      erreur: { type: "etranger" },
      message: "Ce fichier n'est pas une Sauvegarde de BuddyBudget.",
    });
  });

  it("refuse une Sauvegarde d'une version plus récente : « Mettez l'app à jour »", () => {
    const preparation = preparerRestauration(enveloppe({ version: 7, budgetCourant: {} }));
    expect(preparation.ok).toBe(false);
    if (preparation.ok) return;
    expect(preparation.erreur).toEqual({ type: "version-trop-recente", version: 7 });
    expect(preparation.message).toMatch(/Mettez l'app à jour\.$/);
  });

  it("refuse une Sauvegarde d'une version inconnue", () => {
    expect(preparerRestauration(enveloppe({ version: "deux" }))).toMatchObject({
      ok: false,
      erreur: { type: "version-inconnue" },
    });
  });

  it("refuse une Sauvegarde aux données abîmées", () => {
    const preparation = preparerRestauration(enveloppe({ ...voyageV1, entries: "?" }));
    expect(preparation).toMatchObject({ ok: false, erreur: { type: "illisible" } });
    if (!preparation.ok) expect(preparation.message).toMatch(/abîmé/);
  });

  it("refuse une Sauvegarde v1 dont la devise locale n'est pas CAD", () => {
    expect(preparerRestauration(enveloppe({ ...voyageV1, local: "EUR" }))).toEqual({
      ok: false,
      erreur: { type: "devise-locale" },
      message: "Cette Sauvegarde a une devise locale autre que CAD : l'app ne sait pas la reprendre.",
    });
  });
});

describe("preparerRestauration : Sauvegarde v1, migrée à la Restauration", () => {
  it("rend l'état v2 migré et un résumé qui annonce la mise à jour", () => {
    const preparation = preparerRestauration(fichier(voyageV1));
    if (!preparation.ok) throw new Error();
    expect(preparation.etat.version).toBe(2);
    expect(preparation.etat.trip?.name).toBe("Voyage USD");
    expect(preparation.resume).toEqual({
      savedAt,
      version: 1,
      miseAJour: true,
      budgetCourant: { balance: 0 },
      voyageActif: {
        nom: "Voyage USD",
        debut: "2026-11-20",
        fin: "2026-12-14",
        // 600 + 50 − 14 / 0,7 − 30
        balance: 600,
        devise: "CAD",
        entrees: 3,
      },
      voyagesArchives: 0,
    });
    expect(lignesDuResume(preparation.resume).at(-1)).toMatch(/mis à jour au format actuel/);
  });

  it("une Sauvegarde v1 sans Voyage donne un état vide", () => {
    const preparation = preparerRestauration(fichier(null));
    expect(preparation).toMatchObject({ ok: true, etat: etatVide(), resume: { version: 1, miseAJour: true } });
  });

  it("accepte le contenu d'un ancien .json comme d'un .txt : seul le contenu compte", () => {
    expect(preparerRestauration(JSON.stringify({ app: "buddybudget", savedAt, data: voyageV1 })).ok).toBe(true);
  });
});

describe("preparerRestauration : Sauvegarde v2", () => {
  it("rend l'état tel quel, sans mise à jour, avec Budget courant, Voyage actif et archives", () => {
    const preparation = preparerRestauration(fichier(etatV2()));
    expect(preparation).toEqual({
      ok: true,
      etat: etatV2(),
      resume: {
        savedAt,
        version: 2,
        miseAJour: false,
        // 100 − 25 − 40 (prélèvement) + 20 (retour de Boston)
        budgetCourant: { balance: 55 },
        voyageActif: { nom: "Paris", debut: "2026-11-20", fin: "2027-01-04", balance: 90, devise: "CAD", entrees: 1 },
        voyagesArchives: 1,
      },
    });
  });
});

describe("aller-retour : Sauvegarde v1 pendant le parcours → Restauration → v2", () => {
  const memoire = (initial: Record<string, string>) => {
    const donnees = new Map(Object.entries(initial));
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => donnees.get(k) ?? null,
      setItem: (k: string, v: string) => void donnees.set(k, v),
      removeItem: (k: string) => void donnees.delete(k),
    });
    return donnees;
  };

  it("le fichier fait pendant le parcours se restaure en v2, Balance identique, v1 intacte", async () => {
    const brutV1 = JSON.stringify(voyageV1);
    const donnees = memoire({ "buddybudget.trip": brutV1 });
    const lancement = charger();
    expect(lancement.ok && lancement.parcours).toBe(true);

    // La Sauvegarde obligatoire du parcours : `data` est la valeur v1 brute.
    const texte = await fichierDeSauvegarde(donneesStockees(), new Date(savedAt)).text();
    expect(JSON.parse(texte).data).toEqual(voyageV1);

    const preparation = preparerRestauration(texte);
    if (!preparation.ok) throw new Error();
    restaurer(preparation.etat);

    const relu = charger();
    expect(relu).toMatchObject({ ok: true, version: 2, parcours: false });
    if (!relu.ok) return;
    expect(relu.etat.trip?.name).toBe("Voyage USD");
    expect(balanceVoyage(relu.etat.trip!)).toBe(600);
    expect(relu.etat.trip?.entries.map((e) => e.id)).toEqual(["1", "2", "3"]);
    expect(donnees.get("buddybudget.trip")).toBe(brutV1);
  });
});

describe("lignesDuResume", () => {
  it("donne la date du fichier, le Budget courant, le Voyage actif et les archives", () => {
    const lignes = lignesDuResume(resumer(etatV2(), savedAt, 2)).map(nbsp);
    expect(lignes[0]).toMatch(/^Sauvegarde du 7 décembre 2026/);
    expect(lignes).toContain("Budget courant : 55,00 $");
    expect(lignes).toContain("Voyage actif : Paris, du 20 nov. 2026 au 4 janv. 2027");
    expect(lignes).toContain("Balance du voyage : 90,00 $");
    expect(lignes).toContain("1 entrée");
    expect(lignes).toContain("1 voyage archivé");
    expect(lignes.some((l) => /mis à jour/.test(l))).toBe(false);
  });

  it("accorde le nombre d'entrées et d'archives", () => {
    const e = etatV2();
    e.trip!.entries = [];
    e.archived = [e.archived[0], e.archived[0]];
    const lignes = lignesDuResume(resumer(e, savedAt, 2));
    expect(lignes).toContain("Aucune entrée");
    expect(lignes).toContain("2 voyages archivés");
  });

  it("dit clairement qu'il n'y a ni Voyage actif ni archive", () => {
    const lignes = lignesDuResume(resumer(etatVide(), savedAt, 2));
    expect(lignes).toContain("Aucun voyage actif");
    expect(lignes).toContain("Aucun voyage archivé");
  });
});
