import { describe, expect, it } from "vitest";
import { etatVide, lire } from "./format";
import { envelopper, fichierDeSauvegarde, lireSauvegarde, nomDeFichier, serialiser } from "./sauvegarde";

const voyage = {
  start: "2026-11-20",
  end: "2026-12-14",
  initialBudget: 600,
  local: "CAD",
  foreign: "USD",
  rate: { value: 0.7134, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
  entries: [
    {
      id: "a3d9e7f0-5b62-4f18-8c2d-7e4a1b9c3d22",
      kind: "purchase",
      amount: 12.75,
      currency: "USD",
      rate: 0.7142,
      note: "Musée",
      date: "2026-11-22T13:15:00.000Z",
    },
  ],
};

const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const maintenant = new Date("2026-12-07T15:04:05.678Z");

describe("envelopper", () => {
  it("met l'état stocké tel quel dans l'enveloppe, datée", () => {
    expect(envelopper(copie(voyage), maintenant)).toEqual({
      app: "buddybudget",
      savedAt: "2026-12-07T15:04:05.678Z",
      data: voyage,
    });
  });

  it("garde null quand il n'y a aucun Voyage", () => {
    expect(envelopper(null, maintenant)).toEqual({
      app: "buddybudget",
      savedAt: "2026-12-07T15:04:05.678Z",
      data: null,
    });
  });
});

describe("nomDeFichier", () => {
  it("porte la date locale du jour", () => {
    expect(nomDeFichier(new Date(2026, 11, 7, 9, 0))).toBe("buddybudget-2026-12-07.txt");
  });

  it("complète mois et jour à deux chiffres, et reste en date locale tard le soir", () => {
    expect(nomDeFichier(new Date(2027, 0, 5, 23, 59))).toBe("buddybudget-2027-01-05.txt");
  });
});

describe("fichierDeSauvegarde", () => {
  // Chrome Android refuse de partager un .json : la Sauvegarde est un .txt en text/plain,
  // dont le contenu reste le JSON de l'enveloppe.
  it("produit un .txt en text/plain qui contient l'enveloppe", async () => {
    const fichier = fichierDeSauvegarde(copie(voyage), maintenant);
    expect(fichier.name).toMatch(/^buddybudget-\d{4}-\d{2}-\d{2}\.txt$/);
    expect(fichier.type).toBe("text/plain");
    expect(JSON.parse(await fichier.text())).toEqual(envelopper(voyage, maintenant));
  });

  it("se relit par lireSauvegarde", async () => {
    const fichier = fichierDeSauvegarde(null, maintenant);
    expect(lireSauvegarde(await fichier.text())).toEqual({
      ok: true,
      savedAt: "2026-12-07T15:04:05.678Z",
      version: 1,
      etat: etatVide(),
    });
  });
});

describe("aller-retour", () => {
  it.each([
    ["un Voyage", voyage],
    ["aucun Voyage (null)", null],
  ])("l'enveloppe relue par lire redonne les mêmes données : %s", (_, data) => {
    const texte = serialiser(envelopper(copie(data), maintenant));
    expect(JSON.parse(texte).data).toEqual(data);
    expect(lire(JSON.parse(texte).data)).toEqual(lire(copie(data)));
  });
});

describe("lireSauvegarde", () => {
  it.each([
    ["un Voyage", voyage],
    ["aucun Voyage (null)", null],
  ])("lit une Sauvegarde de l'app : %s", (_, data) => {
    const texte = serialiser(envelopper(copie(data), maintenant));
    expect(lireSauvegarde(texte)).toEqual({ ...lire(copie(data)), savedAt: "2026-12-07T15:04:05.678Z" });
  });

  it.each([
    ["du JSON invalide", "{ app: buddybudget"],
    ["un fichier d'une autre app", JSON.stringify({ app: "travelspend", savedAt: "2026-12-07", data: null })],
    ["un état brut sans enveloppe", JSON.stringify(voyage)],
    ["une enveloppe sans data", JSON.stringify({ app: "buddybudget", savedAt: "2026-12-07T00:00:00Z" })],
    ["une enveloppe sans date", JSON.stringify({ app: "buddybudget", data: null })],
    ["une enveloppe à la date illisible", JSON.stringify({ app: "buddybudget", savedAt: "hier", data: null })],
    ["un tableau", "[]"],
    ["null", "null"],
  ])("refuse comme étranger %s", (_, texte) => {
    expect(lireSauvegarde(texte)).toEqual({ ok: false, erreur: { type: "etranger" } });
  });

  it("rend l'erreur de lecture des données de l'enveloppe", () => {
    const illisible = JSON.stringify({ app: "buddybudget", savedAt: "2026-12-07T00:00:00Z", data: { foo: 1 } });
    expect(lireSauvegarde(illisible)).toEqual({ ok: false, erreur: { type: "illisible" } });
    const recente = JSON.stringify({ app: "buddybudget", savedAt: "2026-12-07T00:00:00Z", data: { version: 9 } });
    expect(lireSauvegarde(recente)).toEqual({
      ok: false,
      erreur: { type: "version-trop-recente", version: 9 },
    });
  });
});
