import { afterEach, describe, expect, it, vi } from "vitest";
import { etatVide, type EtatV2 } from "./format";
import {
  ConflitEcriture,
  aChangeAilleurs,
  charger,
  cleIllisible,
  donneesStockees,
  enregistrer,
  mettreAJour,
  restaurer,
  sauvegardeAJour,
  texteStocke,
} from "./storage";

const V1 = "buddybudget.trip";
const DATA = "buddybudget.data";

const voyageV1 = {
  start: "2026-11-20",
  end: "2026-12-14",
  initialBudget: 600,
  local: "CAD",
  foreign: "USD",
  rate: { value: 0.71, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
  entries: [
    { id: "1", kind: "topup", amount: 50, currency: "CAD", rate: 0.71, note: "", date: "2026-11-25T09:30:00.000Z" },
  ],
  inconnu: "gardé",
};

const etatV2 = (startBalance = 42): EtatV2 => ({ ...etatVide(), budget: { startBalance, entries: [] } });

/** Un faux stockage qui garde vraiment ses valeurs. */
const memoire = (initial: Record<string, string> = {}) => {
  const donnees = new Map(Object.entries(initial));
  vi.stubGlobal("localStorage", {
    getItem: vi.fn((k: string) => donnees.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void donnees.set(k, v)),
    removeItem: vi.fn((k: string) => void donnees.delete(k)),
  });
  return donnees;
};

const changement = (donnees: Map<string, string>) =>
  JSON.parse(donnees.get("buddybudget.device") ?? "{}").dernierChangement;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("charger : quelle clé", () => {
  it("lit buddybudget.data quand elle existe, sans regarder la v1", () => {
    memoire({ [DATA]: JSON.stringify(etatV2()), [V1]: JSON.stringify(voyageV1) });
    expect(charger()).toEqual({ ok: true, version: 2, etat: etatV2(), parcours: false });
  });

  it("sinon lit buddybudget.trip (v1) et demande le parcours de migration", () => {
    memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    expect(c.ok && c.version).toBe(1);
    expect(c.ok && c.parcours).toBe(true);
    expect(c.ok && c.etat.trip?.name).toBe("Voyage USD");
  });

  it.each([
    ["aucune donnée", {}],
    ["une v1 à null", { [V1]: "null" }],
  ])("%s : état vide, sans parcours", (_, initial) => {
    memoire(initial);
    expect(charger()).toEqual({ ok: true, version: 1, etat: etatVide(), parcours: false });
  });

  it("une v1 non CAD est refusée (devise locale)", () => {
    memoire({ [V1]: JSON.stringify({ ...voyageV1, local: "EUR" }) });
    expect(charger()).toEqual({ ok: false, erreur: { type: "devise-locale" } });
  });

  it("une buddybudget.data illisible ne retombe jamais sur la v1", () => {
    memoire({ [DATA]: "{ abîmé", [V1]: JSON.stringify(voyageV1) });
    expect(charger()).toEqual({ ok: false, erreur: { type: "illisible" } });
  });
});

describe("verrou d'écriture", () => {
  it("refuse d'écrire après une lecture illisible, sans toucher au stockage", () => {
    const donnees = memoire({ [V1]: "{ pas du json" });
    charger();
    expect(() => enregistrer(etatV2())).toThrow(/refusée/);
    expect([...donnees.keys()]).toEqual([V1]);
  });

  it("verrouille quand le stockage est inaccessible", () => {
    memoire();
    charger();
    const stockage = { getItem: vi.fn(() => { throw new Error("SecurityError"); }), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal("localStorage", stockage);
    expect(charger()).toEqual({ ok: false, erreur: { type: "stockage-inaccessible" } });
    expect(() => enregistrer(etatV2())).toThrow();
    expect(stockage.setItem).not.toHaveBeenCalled();
  });

  it("pendant le parcours, rien ne s'écrit avant « Mettre à jour »", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    charger();
    expect(() => enregistrer(etatV2())).toThrow(/refusée/);
    expect(() => enregistrer(etatV2(), "automatique")).toThrow();
    expect([...donnees.keys()]).toEqual([V1]);
  });

  it("après une lecture réussie, écrit toute la valeur dans buddybudget.data, jamais dans buddybudget.trip", () => {
    const donnees = memoire({ [V1]: "null" });
    charger();
    enregistrer(etatV2(7));
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(7));
    expect(donnees.get(V1)).toBe("null");
  });

  it("refuse d'écrire un état qui ne se relirait pas, sans toucher au stockage", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    const abime = { ...etatV2(), budget: { startBalance: "12", entries: [] } } as unknown as EtatV2;
    expect(() => enregistrer(abime)).toThrow(/relirait/);
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(1));
  });
});

describe("mettreAJour (parcours de migration)", () => {
  it("écrit l'état migré dans buddybudget.data et laisse buddybudget.trip intacte", () => {
    const brutV1 = JSON.stringify(voyageV1);
    const donnees = memoire({ [V1]: brutV1 });
    const c = charger();
    if (!c.ok) throw new Error();
    mettreAJour(c.etat, texteStocke());
    expect(donnees.get(V1)).toBe(brutV1);
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(c.etat);
    // Le lancement suivant lit la v2, sans parcours.
    expect(charger()).toEqual({ ok: true, version: 2, etat: c.etat, parcours: false });
  });

  it("lève le verrou du parcours", () => {
    memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    mettreAJour(c.etat, texteStocke());
    expect(() => enregistrer(c.etat)).not.toThrow();
  });

  it("ne note pas de changement : les données sont celles qu'on vient de sauvegarder", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    mettreAJour(c.etat, texteStocke());
    expect(changement(donnees)).toBeUndefined();
  });

  it("refusée hors du parcours", () => {
    memoire({ [DATA]: JSON.stringify(etatV2()) });
    charger();
    expect(() => mettreAJour(etatV2(), texteStocke())).toThrow();
  });
});

describe("donneesStockees (pour la Sauvegarde)", () => {
  it("pendant le parcours : la valeur v1 brute, champs inconnus compris", () => {
    memoire({ [V1]: JSON.stringify(voyageV1) });
    charger();
    expect(donneesStockees()).toEqual(voyageV1);
  });

  it("en v2 : la valeur brute de buddybudget.data", () => {
    memoire({ [DATA]: JSON.stringify({ ...etatV2(), inconnu: 1 }), [V1]: JSON.stringify(voyageV1) });
    charger();
    expect(donneesStockees()).toEqual({ ...etatV2(), inconnu: 1 });
  });

  it("rend null quand rien n'est stocké", () => {
    memoire();
    charger();
    expect(donneesStockees()).toBeNull();
  });

  it("refuse tant que les données n'ont pas été lues avec succès", () => {
    memoire({ [DATA]: "{ pas du json" });
    charger();
    expect(() => donneesStockees()).toThrow();
  });
});

describe("restaurer", () => {
  it("remplace les données par celles de la Sauvegarde, dans buddybudget.data", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    restaurer(etatV2(2));
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(2));
    expect(charger()).toEqual({ ok: true, version: 2, etat: etatV2(2), parcours: false });
  });

  it("depuis le parcours : écrit buddybudget.data, buddybudget.trip reste intacte", () => {
    const brutV1 = JSON.stringify(voyageV1);
    const donnees = memoire({ [V1]: brutV1 });
    charger();
    restaurer(etatV2(3));
    expect(donnees.get(V1)).toBe(brutV1);
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(3));
    expect(() => enregistrer(etatV2(4))).not.toThrow();
  });

  it("depuis une v1 illisible : copie sous buddybudget.trip.illisible, buddybudget.trip intacte", () => {
    const donnees = memoire({ [V1]: "{ pas du json" });
    expect(charger().ok).toBe(false);
    expect(cleIllisible()).toBe("buddybudget.trip.illisible");
    restaurer(etatV2());
    expect(donnees.get("buddybudget.trip.illisible")).toBe("{ pas du json");
    expect(donnees.get(V1)).toBe("{ pas du json");
    expect(charger()).toEqual({ ok: true, version: 2, etat: etatV2(), parcours: false });
    expect(() => enregistrer(etatV2())).not.toThrow();
  });

  it("depuis une buddybudget.data illisible : copie sous buddybudget.data.illisible", () => {
    const donnees = memoire({ [DATA]: '{"version":2}' });
    expect(charger().ok).toBe(false);
    expect(cleIllisible()).toBe("buddybudget.data.illisible");
    restaurer(etatV2());
    expect(donnees.get("buddybudget.data.illisible")).toBe('{"version":2}');
    expect(donnees.has("buddybudget.trip.illisible")).toBe(false);
  });

  it("ne fait pas de copie quand les données étaient lisibles", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2()) });
    charger();
    restaurer(etatV2(9));
    expect([...donnees.keys()].filter((k) => k.endsWith(".illisible"))).toEqual([]);
  });

  it("si l'écriture échoue, le verrou reste en place", () => {
    memoire({ [DATA]: "{ pas du json" });
    charger();
    const ecrire = vi.mocked(localStorage.setItem).getMockImplementation()!;
    vi.mocked(localStorage.setItem).mockImplementation((k: string, v: string) => {
      if (k === DATA) throw new Error("QuotaExceededError");
      ecrire(k, v);
    });
    expect(() => restaurer(etatV2())).toThrow();
    expect(() => enregistrer(etatV2())).toThrow(/refusée/);
  });

  it("compte comme un changement, même vers un état vide", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2()) });
    charger();
    restaurer(etatVide());
    expect(changement(donnees)).toBeTypeOf("string");
  });
});

describe("marqueur « changé depuis » au point d'écriture", () => {
  it("toute écriture du parent note un changement, à l'heure de l'écriture", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T15:00:00.000Z") });
    const donnees = memoire();
    charger();
    enregistrer(etatV2());
    expect(changement(donnees)).toBe("2026-12-07T15:00:00.000Z");
  });

  it("une mise à jour automatique du Taux ne compte pas comme un changement", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2()) });
    charger();
    enregistrer(etatV2(5), "automatique");
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(5));
    expect(changement(donnees)).toBeUndefined();
  });

  it("une écriture échouée ne note rien", () => {
    const donnees = memoire();
    charger();
    const ecrire = vi.mocked(localStorage.setItem).getMockImplementation()!;
    vi.mocked(localStorage.setItem).mockImplementation((k: string, v: string) => {
      if (k === DATA) throw new Error("QuotaExceededError");
      ecrire(k, v);
    });
    expect(() => enregistrer(etatV2())).toThrow();
    expect(changement(donnees)).toBeUndefined();
  });
});

describe("concurrence entre onglets", () => {
  it("deux onglets en parcours : le second « Mettre à jour » est refusé, sans écraser", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const b = charger(); // l'onglet B lit la v1…
    if (!b.ok) throw new Error();
    // …pendant que l'onglet A met à jour puis ajoute un Achat.
    const deA = JSON.stringify({ ...etatV2(), version: 2 });
    donnees.set(DATA, deA);
    expect(aChangeAilleurs()).toBe("donnees");
    expect(() => mettreAJour(b.etat, texteStocke())).toThrow(ConflitEcriture);
    expect(donnees.get(DATA)).toBe(deA);
    // B relit : il passe aux données déjà migrées, sans parcours.
    expect(charger()).toEqual({ ok: true, version: 2, etat: etatV2(), parcours: false });
    expect(aChangeAilleurs()).toBeNull();
  });

  it("refuse d'écrire si la valeur stockée a changé depuis la lecture", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    const autre = JSON.stringify(etatV2(2));
    donnees.set(DATA, autre);
    expect(() => enregistrer(etatV2(3))).toThrow(ConflitEcriture);
    expect(() => enregistrer(etatV2(3), "automatique")).toThrow(ConflitEcriture);
    expect(donnees.get(DATA)).toBe(autre);
    expect(changement(donnees)).toBeUndefined();
  });

  it("refuse aussi si la valeur a disparu ou est apparue", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    donnees.delete(DATA);
    expect(() => enregistrer(etatV2(3))).toThrow(ConflitEcriture);

    const d2 = memoire({});
    charger();
    d2.set(DATA, JSON.stringify(etatV2(9)));
    expect(() => enregistrer(etatV2(3))).toThrow(ConflitEcriture);
  });

  it("ses propres écritures successives ne sont pas des conflits", () => {
    memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    enregistrer(etatV2(2));
    enregistrer(etatV2(3), "automatique");
    expect(aChangeAilleurs()).toBeNull();
    expect(() => enregistrer(etatV2(4))).not.toThrow();
  });

  it("après « Mettre à jour », l'onglet connaît ce qu'il a écrit", () => {
    memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    mettreAJour(c.etat, texteStocke());
    expect(aChangeAilleurs()).toBeNull();
    expect(() => enregistrer(c.etat)).not.toThrow();
  });

  it("la Restauration remplace tout, même après un changement ailleurs, puis le connaît", () => {
    const donnees = memoire({ [DATA]: JSON.stringify(etatV2(1)) });
    charger();
    donnees.set(DATA, JSON.stringify(etatV2(2)));
    restaurer(etatV2(5));
    expect(JSON.parse(donnees.get(DATA)!)).toEqual(etatV2(5));
    expect(aChangeAilleurs()).toBeNull();
    expect(() => enregistrer(etatV2(6))).not.toThrow();
  });

  it("aChangeAilleurs reste faux sur des données illisibles (rien à relire)", () => {
    const donnees = memoire({ [DATA]: "{ abîmé" });
    charger();
    donnees.set(DATA, JSON.stringify(etatV2()));
    expect(aChangeAilleurs()).toBeNull();
  });
});

describe("parcours : la v1 changée par l'ancienne app dans un autre onglet", () => {
  const avecAchat = () => ({
    ...voyageV1,
    entries: [...voyageV1.entries, { id: "9", kind: "purchase", amount: 9, currency: "CAD", rate: 0.71, note: "", date: "2026-12-07T10:00:00.000Z" }],
  });

  it("« Mettre à jour » est refusé (conflit v1), rien n'est écrit", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    const nouveau = JSON.stringify(avecAchat());
    donnees.set(V1, nouveau);
    expect(aChangeAilleurs()).toBe("v1");
    let erreur: unknown;
    try {
      mettreAJour(c.etat, texteStocke());
    } catch (e) {
      erreur = e;
    }
    expect(erreur).toBeInstanceOf(ConflitEcriture);
    expect((erreur as ConflitEcriture).cle).toBe("v1");
    expect(donnees.has(DATA)).toBe(false);
    expect(donnees.get(V1)).toBe(nouveau);
    // Relire : le parcours reprend avec la v1 à jour, Achat compris.
    const relu = charger();
    expect(relu.ok && relu.parcours && relu.etat.trip?.entries.length).toBe(2);
    expect(aChangeAilleurs()).toBeNull();
  });

  it("la Sauvegarde du parcours contient la v1 lue au chargement, celle que reflète l'état migré", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    charger();
    donnees.set(V1, JSON.stringify(avecAchat()));
    expect(donneesStockees()).toEqual(voyageV1);
  });

  it("une v1 inchangée n'empêche pas la mise à jour", () => {
    memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    expect(aChangeAilleurs()).toBeNull();
    expect(() => mettreAJour(c.etat, texteStocke())).not.toThrow();
  });

  it("après la mise à jour, la v1 n'est plus surveillée (elle n'est plus lue)", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    mettreAJour(c.etat, texteStocke());
    donnees.set(V1, JSON.stringify(avecAchat()));
    expect(aChangeAilleurs()).toBeNull();
    expect(() => enregistrer(c.etat)).not.toThrow();
  });
});

describe("parcours : la Sauvegarde exigée est celle des données lues et stockées", () => {
  it("sans Sauvegarde, « Mettre à jour » est refusé", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    expect(sauvegardeAJour(undefined)).toBe(false);
    expect(() => mettreAJour(c.etat, undefined)).toThrow(ConflitEcriture);
    expect(donnees.has(DATA)).toBe(false);
  });

  it("partage qui finit après un changement de la v1 (relue entre-temps) : refus", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    charger();
    const texteDuFichier = texteStocke(); // capturé en construisant le fichier
    // Pendant le partage : l'ancienne app écrit, l'onglet relit (événement storage).
    donnees.set(V1, JSON.stringify({ ...voyageV1, initialBudget: 700 }));
    const relu = charger();
    if (!relu.ok) throw new Error();
    // Le partage réussit ensuite : son texte est l'ancien instantané.
    expect(sauvegardeAJour(texteDuFichier)).toBe(false);
    let erreur: unknown;
    try {
      mettreAJour(relu.etat, texteDuFichier);
    } catch (e) {
      erreur = e;
    }
    expect(erreur).toBeInstanceOf(ConflitEcriture);
    expect((erreur as ConflitEcriture).cle).toBe("v1");
    expect(donnees.has(DATA)).toBe(false);
    // Une nouvelle Sauvegarde, des données relues, est acceptée.
    const nouveau = texteStocke();
    expect(sauvegardeAJour(nouveau)).toBe(true);
    expect(() => mettreAJour(relu.etat, nouveau)).not.toThrow();
    expect(JSON.parse(donnees.get(DATA)!).trip.contribution).toBe(700);
  });

  it("Sauvegarde à jour mais v1 changée avant le clic : refus", () => {
    const donnees = memoire({ [V1]: JSON.stringify(voyageV1) });
    const c = charger();
    if (!c.ok) throw new Error();
    const texte = texteStocke();
    expect(sauvegardeAJour(texte)).toBe(true);
    donnees.set(V1, JSON.stringify({ ...voyageV1, initialBudget: 1 }));
    expect(sauvegardeAJour(texte)).toBe(false);
    expect(() => mettreAJour(c.etat, texte)).toThrow(ConflitEcriture);
  });

  it("hors parcours, aucune Sauvegarde n'est « à jour » pour une mise à jour", () => {
    memoire({ [DATA]: JSON.stringify(etatV2()) });
    charger();
    expect(sauvegardeAJour(texteStocke())).toBe(false);
  });
});
