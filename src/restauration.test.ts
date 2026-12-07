import { describe, expect, it } from "vitest";
import { envelopper, serialiser } from "./sauvegarde";
import { lignesDuResume, preparerRestauration, resumer } from "./restauration";

const voyage = {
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

const savedAt = "2026-12-07T15:04:05.678Z";
const fichier = (data: unknown) => serialiser(envelopper(data, new Date(savedAt)));
const enveloppe = (data: unknown) => JSON.stringify({ app: "buddybudget", savedAt, data });

describe("preparerRestauration : refus sans rien toucher", () => {
  it.each([
    ["un JSON d'une autre app", JSON.stringify({ app: "travelspend", savedAt, data: null })],
    ["un JSON quelconque", JSON.stringify({ nom: "liste de courses" })],
    ["un état brut, sans enveloppe", JSON.stringify(voyage)],
    ["un texte qui n'est pas du JSON", "Bonjour"],
  ])("refuse %s comme étranger", (_, texte) => {
    const preparation = preparerRestauration(texte);
    expect(preparation).toEqual({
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
    expect(preparation.message).toMatch(/version plus récente/);
    expect(preparation.message).toMatch(/Mettez l'app à jour\.$/);
  });

  it("refuse une Sauvegarde d'une version inconnue", () => {
    const preparation = preparerRestauration(enveloppe({ version: "deux" }));
    expect(preparation).toMatchObject({ ok: false, erreur: { type: "version-inconnue" } });
  });

  it("refuse une Sauvegarde aux données abîmées", () => {
    const preparation = preparerRestauration(enveloppe({ ...voyage, entries: "?" }));
    expect(preparation).toMatchObject({ ok: false, erreur: { type: "illisible" } });
    if (!preparation.ok) expect(preparation.message).toMatch(/abîmé/);
  });
});

describe("preparerRestauration : Sauvegarde v1", () => {
  it("rend l'état à écrire et son résumé, avec la date du fichier", () => {
    const preparation = preparerRestauration(fichier(voyage));
    expect(preparation).toEqual({
      ok: true,
      etat: voyage,
      resume: {
        savedAt,
        version: 1,
        miseAJour: false,
        voyageActif: {
          debut: "2026-11-20",
          fin: "2026-12-14",
          // 600 + 50 − 14 / 0,7 − 30
          balance: 600,
          devise: "CAD",
          entrees: 3,
        },
      },
    });
  });

  it("résume une Sauvegarde sans Voyage", () => {
    const preparation = preparerRestauration(fichier(null));
    expect(preparation).toEqual({
      ok: true,
      etat: null,
      resume: { savedAt, version: 1, miseAJour: false, voyageActif: null },
    });
  });

  it("accepte le contenu d'un ancien .json comme d'un .txt : seul le contenu compte", () => {
    const compact = JSON.stringify({ app: "buddybudget", savedAt, data: voyage });
    expect(preparerRestauration(compact).ok).toBe(true);
  });
});

describe("lignesDuResume", () => {
  const nbsp = (s: string) => s.replace(/[  ]/g, " ");

  it("donne la date du fichier et le Voyage : dates, Balance, nombre d'entrées", () => {
    const lignes = lignesDuResume(resumer(voyage as never, savedAt, 1)).map(nbsp);
    expect(lignes[0]).toMatch(/^Sauvegarde du 7 décembre 2026/);
    expect(lignes).toContain("Voyage du 20 nov. au 14 déc. 2026");
    expect(lignes).toContain("Balance : 600,00 $");
    expect(lignes).toContain("3 entrées");
  });

  it("accorde le nombre d'entrées", () => {
    const un = { ...voyage, entries: voyage.entries.slice(0, 1) };
    expect(lignesDuResume(resumer(un as never, savedAt, 1))).toContain("1 entrée");
    const zero = { ...voyage, entries: [] };
    expect(lignesDuResume(resumer(zero as never, savedAt, 1))).toContain("Aucune entrée");
  });

  it("dit clairement qu'il n'y a aucun Voyage", () => {
    expect(lignesDuResume(resumer(null, savedAt, 1))).toContain("Aucun voyage");
  });

  it("annonce la mise à jour d'un fichier d'une version plus ancienne", () => {
    const ancien = { ...resumer(null, savedAt, 1), version: 1, miseAJour: true };
    expect(lignesDuResume(ancien).at(-1)).toMatch(/mis à jour au format actuel/);
  });
});
