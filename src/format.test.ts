import { describe, expect, it } from "vitest";
import { VERSION_COURANTE, lire, lireTexte } from "./format";

// Un Voyage v1 tel que l'app l'écrit sous `buddybudget.trip` (anonymisé).
// Le premier Achat est daté avant le départ : une entrée sans rapport avec le
// voyage, qui doit être lue telle quelle.
const voyageReel = {
  start: "2026-11-20",
  end: "2026-12-14",
  initialBudget: 600,
  local: "CAD",
  foreign: "USD",
  rate: { value: 0.7134, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
  entries: [
    {
      id: "6f1c2b9e-0d4a-4c3e-9a51-2f7e8b1d0c11",
      kind: "purchase",
      amount: 24.5,
      currency: "CAD",
      rate: 0.7151,
      note: "Jeu vidéo",
      date: "2026-11-02T19:03:44.512Z",
    },
    {
      id: "a3d9e7f0-5b62-4f18-8c2d-7e4a1b9c3d22",
      kind: "purchase",
      amount: 12.75,
      currency: "USD",
      rate: 0.7142,
      note: "",
      date: "2026-11-22T13:15:00.000Z",
    },
    {
      id: "c8b4a2e1-9f37-4d65-b0a8-1e2f3c4d5e33",
      kind: "topup",
      amount: 50,
      currency: "CAD",
      rate: 0.7139,
      note: "Grand-maman",
      date: "2026-11-25T09:30:00.000Z",
    },
  ],
};

const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe("lire (valeur déjà parsée)", () => {
  it("la version courante est encore la v1", () => {
    expect(VERSION_COURANTE).toBe(1);
  });

  it("lit un Voyage v1 réel tel quel, Achat hors voyage compris", () => {
    expect(lire(copie(voyageReel))).toEqual({ ok: true, version: 1, etat: voyageReel });
  });

  it("rend la version source de la donnée lue", () => {
    const lecture = lire(copie(voyageReel));
    expect(lecture.ok && lecture.version).toBe(1);
  });

  it("lit null comme un état v1 sans Voyage", () => {
    expect(lire(null)).toEqual({ ok: true, version: 1, etat: null });
  });

  it("refuse un objet sans forme de Voyage", () => {
    expect(lire({ foo: 1 })).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it.each([
    ["un nombre", 42],
    ["une chaîne", "voyage"],
    ["un tableau", [voyageReel]],
    ["undefined", undefined],
  ])("refuse %s", (_, valeur) => {
    expect(lire(valeur)).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it.each([
    ["sans entries", (v: any) => delete v.entries],
    ["une devise inconnue", (v: any) => (v.foreign = "JPY")],
    ["un Budget initial en texte", (v: any) => (v.initialBudget = "600")],
    ["un Taux sans valeur", (v: any) => delete v.rate.value],
    ["une entrée d'un type inconnu", (v: any) => (v.entries[0].kind = "gift")],
    ["une entrée sans montant", (v: any) => (v.entries[1].amount = null)],
    ["une entrée sans note", (v: any) => delete v.entries[2].note],
  ])("refuse un Voyage abîmé : %s", (_, abimer) => {
    const v = copie(voyageReel);
    abimer(v);
    expect(lire(v)).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it.each([
    ["non entier", 1.5],
    ["nul", 0],
    ["négatif", -3],
    ["en texte", "2"],
    ["null", null],
  ])("refuse une version %s comme inconnue", (_, version) => {
    expect(lire({ ...copie(voyageReel), version })).toEqual({
      ok: false,
      erreur: { type: "version-inconnue" },
    });
  });

  it("refuse un champ version à 1, que la v1 ne porte jamais", () => {
    expect(lire({ ...copie(voyageReel), version: 1 })).toEqual({
      ok: false,
      erreur: { type: "version-inconnue" },
    });
  });

  it("refuse une version plus récente que l'app", () => {
    expect(lire({ version: 2, budget: {} })).toEqual({
      ok: false,
      erreur: { type: "version-trop-recente", version: 2 },
    });
    expect(lire({ version: 17 })).toEqual({
      ok: false,
      erreur: { type: "version-trop-recente", version: 17 },
    });
  });
});

describe("lireTexte (valeur brute du localStorage)", () => {
  it("lit une clé absente comme un état sans Voyage", () => {
    expect(lireTexte(null)).toEqual({ ok: true, version: 1, etat: null });
  });

  it("lit le JSON d'un Voyage v1 réel tel quel", () => {
    expect(lireTexte(JSON.stringify(voyageReel))).toEqual({ ok: true, version: 1, etat: voyageReel });
  });

  it.each([
    ["du JSON invalide", "{ start: 2026"],
    ["du JSON tronqué", JSON.stringify(voyageReel).slice(0, 80)],
    ["une chaîne vide", ""],
  ])("refuse %s", (_, texte) => {
    expect(lireTexte(texte)).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it("refuse un objet avec une version inconnue", () => {
    expect(lireTexte('{"version":"abc"}')).toEqual({
      ok: false,
      erreur: { type: "version-inconnue" },
    });
  });
});
