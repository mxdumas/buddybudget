import { describe, expect, it } from "vitest";
import { summarize } from "./budget";
import { VERSION_COURANTE, etatVide, lire, lireTexte, type EtatV2 } from "./format";
import { instantDuJour } from "./jour";

// Un Voyage v1 tel que l'app l'écrit sous `buddybudget.trip` (anonymisé).
// Le premier Achat est daté avant le départ : une entrée sans rapport avec le
// voyage, qui doit être lue et migrée telle quelle.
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

/** La Balance v1, calculée comme l'ancienne app : Budget initial + Recharges − Achats, au Taux de chaque entrée. */
const balanceV1 = (v: typeof voyageReel) =>
  v.entries.reduce(
    (b, e) => b + (e.kind === "topup" ? 1 : -1) * (e.currency === v.local ? e.amount : e.amount / e.rate),
    v.initialBudget,
  );

const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const migre = (v1: unknown): EtatV2 => {
  const lecture = lire(v1);
  if (!lecture.ok) throw new Error(`lecture refusée : ${lecture.erreur.type}`);
  return lecture.etat;
};

/** Un état v2 complet : Budget courant, Voyage actif, un Voyage archivé de chaque sort. */
const etatV2 = (): EtatV2 => ({
  version: 2,
  budget: {
    startBalance: 120,
    entries: [
      { id: "b1", kind: "purchase", amount: 15, note: "Cinéma", date: "2026-12-01T17:00:00.000Z" },
      { id: "b2", kind: "topup", amount: 20, note: "", date: "2026-12-02T10:00:00.000Z" },
    ],
  },
  trip: {
    id: "t1",
    name: "Paris",
    start: "2027-03-01",
    end: "2027-03-10",
    foreign: "EUR",
    rate: { value: 0.66, fetchedAt: "2026-12-06T15:42:10.123Z", manual: true },
    withdrawal: 100,
    contribution: 300,
    createdAt: "2026-12-05T12:00:00.000Z",
    entries: [
      { id: "e1", kind: "purchase", amount: 10, currency: "EUR", rate: 0.66, note: "", date: "2027-03-02T09:00:00.000Z" },
      { id: "e2", kind: "topup", amount: 50, currency: "CAD", rate: 0.66, note: "", date: "2027-03-03T17:00:00.000Z", source: "budget" },
      { id: "e3", kind: "topup", amount: 20, currency: "EUR", rate: 0.66, note: "", date: "2027-03-04T17:00:00.000Z", source: "exterieur" },
    ],
  },
  archived: [
    {
      id: "a1",
      name: "New York",
      start: "2026-06-01",
      end: "2026-06-05",
      foreign: "USD",
      rate: { value: 0.73, fetchedAt: "2026-06-05T00:00:00.000Z", manual: false },
      withdrawal: 0,
      contribution: 200,
      createdAt: "2026-05-20T16:00:00.000Z",
      entries: [],
      archivedAt: "2026-06-06T08:00:00.000Z",
      outcome: "revenue",
      transferred: 200,
    },
    {
      id: "a2",
      name: "Boston",
      start: "2026-08-01",
      end: "2026-08-02",
      foreign: "USD",
      rate: { value: 0.73, fetchedAt: "2026-08-02T00:00:00.000Z", manual: false },
      withdrawal: 50,
      contribution: 0,
      createdAt: "2026-07-30T16:00:00.000Z",
      entries: [
        { id: "x", kind: "purchase", amount: 73, currency: "USD", rate: 0.73, note: "", date: "2026-08-01T16:00:00.000Z" },
      ],
      archivedAt: "2026-08-03T08:00:00.000Z",
      outcome: "deficit-reporte",
      transferred: -50,
    },
    {
      id: "a3",
      name: "Québec",
      start: "2026-09-01",
      end: "2026-09-02",
      foreign: "EUR",
      rate: { value: 0.66, fetchedAt: "2026-09-02T00:00:00.000Z", manual: false },
      withdrawal: 0,
      contribution: 10,
      createdAt: "2026-09-01T16:00:00.000Z",
      entries: [
        { id: "y", kind: "purchase", amount: 20, currency: "CAD", rate: 0.66, note: "", date: "2026-09-01T16:00:00.000Z" },
      ],
      archivedAt: "2026-09-03T08:00:00.000Z",
      outcome: "deficit-laisse",
      transferred: 0,
    },
  ],
});

describe("version courante", () => {
  it("est la v2", () => {
    expect(VERSION_COURANTE).toBe(2);
  });
});

describe("migration v1 → v2", () => {
  it("le Voyage réel devient le Voyage actif « Voyage USD », Balance identique au centime", () => {
    const etat = migre(copie(voyageReel));
    expect(etat.trip?.name).toBe("Voyage USD");
    const balance = summarize(etat.trip!, "2026-12-07").balanceLocal;
    expect(balance).toBe(balanceV1(voyageReel));
    expect(Math.round(balance * 100)).toBe(Math.round(balanceV1(voyageReel) * 100));
  });

  it("rend la version source (1) pour que le lancement ouvre le parcours", () => {
    const lecture = lire(copie(voyageReel));
    expect(lecture.ok && lecture.version).toBe(1);
  });

  it("construit l'état v2 attendu, entrées intactes, Achat hors voyage compris", () => {
    expect(migre(copie(voyageReel))).toEqual({
      version: 2,
      budget: { startBalance: 0, entries: [] },
      trip: {
        id: "voyage-v1",
        name: "Voyage USD",
        start: "2026-11-20",
        end: "2026-12-14",
        foreign: "USD",
        rate: { value: 0.7134, fetchedAt: "2026-12-06T15:42:10.123Z", manual: false },
        withdrawal: 0,
        contribution: 600,
        // L'instant le plus ancien connu : l'Achat d'avant le départ.
        createdAt: "2026-11-02T19:03:44.512Z",
        entries: [
          voyageReel.entries[0],
          voyageReel.entries[1],
          { ...voyageReel.entries[2], source: "exterieur" },
        ],
      },
      archived: [],
    });
  });

  it("date la création à midi local du départ quand aucune entrée n'est plus ancienne", () => {
    const v = { ...copie(voyageReel), entries: copie(voyageReel.entries.slice(1)) };
    expect(migre(v).trip?.createdAt).toBe(instantDuJour("2026-11-20"));
    expect(migre({ ...v, entries: [] }).trip?.createdAt).toBe(instantDuJour("2026-11-20"));
  });

  it("compare les instants, pas les chaînes : une entrée datée avec décalage horaire", () => {
    const v = copie(voyageReel) as any;
    v.entries = [{ ...v.entries[1], date: "2026-11-01T23:30:00-05:00" }];
    expect(migre(v).trip?.createdAt).toBe("2026-11-02T04:30:00.000Z");
  });

  it("garde les champs inconnus des entrées", () => {
    const v = copie(voyageReel) as any;
    v.entries[0].extra = "gardé";
    expect((migre(v).trip!.entries[0] as any).extra).toBe("gardé");
  });

  it("un départ invalide ne fait pas planter : la création vient de la plus ancienne entrée valide", () => {
    const v = { ...copie(voyageReel), start: "not-a-date" };
    expect(migre(v).trip?.createdAt).toBe("2026-11-02T19:03:44.512Z");
  });

  it("une date d'entrée invalide est ignorée pour la création, et l'entrée gardée telle quelle", () => {
    const v = copie(voyageReel) as any;
    v.entries[0].date = "hier";
    const etat = migre(v);
    // Restent l'entrée du 22 nov. et midi local du départ (20 nov.), plus ancien.
    expect(etat.trip?.createdAt).toBe(instantDuJour("2026-11-20"));
    expect(etat.trip?.entries[0].date).toBe("hier");
    expect(migre({ ...v, entries: [v.entries[0]] }).trip?.createdAt).toBe(instantDuJour("2026-11-20"));
  });

  it("sans aucune date valide (départ ni entrée), refuse proprement comme illisible", () => {
    const v = { ...copie(voyageReel), start: "not-a-date", entries: [{ ...copie(voyageReel.entries[0]), date: "?" }] };
    expect(lire(v)).toEqual({ ok: false, erreur: { type: "illisible" } });
    expect(lire({ ...v, entries: [] })).toEqual({ ok: false, erreur: { type: "illisible" } });
    expect(lireTexte(JSON.stringify(v))).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it("null (aucun Voyage) donne un état v2 vide", () => {
    expect(lire(null)).toEqual({ ok: true, version: 1, etat: etatVide() });
    expect(etatVide()).toEqual({ version: 2, budget: { startBalance: 0, entries: [] }, trip: null, archived: [] });
  });

  it("refuse un Voyage dont la devise locale n'est pas CAD (erreur dédiée)", () => {
    expect(lire({ ...copie(voyageReel), local: "EUR" })).toEqual({ ok: false, erreur: { type: "devise-locale" } });
  });

  it("ne modifie pas la donnée v1 lue", () => {
    const v = copie(voyageReel);
    migre(v);
    expect(v).toEqual(voyageReel);
  });

  it("l'état migré est un état v2 valide (relu tel quel)", () => {
    const etat = migre(copie(voyageReel));
    expect(lire(copie(etat))).toEqual({ ok: true, version: 2, etat });
  });
});

describe("lire : v1", () => {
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
    expect(lire({ ...copie(voyageReel), version })).toEqual({ ok: false, erreur: { type: "version-inconnue" } });
  });

  it("refuse un champ version à 1, que la v1 ne porte jamais", () => {
    expect(lire({ ...copie(voyageReel), version: 1 })).toEqual({ ok: false, erreur: { type: "version-inconnue" } });
  });
});

describe("lire : v2", () => {
  it("lit un état v2 complet tel quel", () => {
    expect(lire(etatV2())).toEqual({ ok: true, version: 2, etat: etatV2() });
  });

  it("lit l'état vide", () => {
    expect(lire(etatVide())).toEqual({ ok: true, version: 2, etat: etatVide() });
  });

  it.each([
    ["sans budget", (e: any) => delete e.budget],
    ["un Solde de départ en texte", (e: any) => (e.budget.startBalance = "0")],
    ["une entrée du Budget courant avec un mauvais type", (e: any) => (e.budget.entries[0].kind = "transfer")],
    ["une entrée du Budget courant sans date", (e: any) => delete e.budget.entries[1].date],
    ["un Voyage actif sans nom", (e: any) => delete e.trip.name],
    ["un Voyage actif sans prélèvement", (e: any) => delete e.trip.withdrawal],
    ["un Voyage actif sans date de création", (e: any) => delete e.trip.createdAt],
    ["une Recharge à la source inconnue", (e: any) => (e.trip.entries[1].source = "banque")],
    ["une devise étrangère inconnue", (e: any) => (e.trip.foreign = "JPY")],
    ["des archives qui ne sont pas une liste", (e: any) => (e.archived = {})],
    ["un Voyage archivé sans sort", (e: any) => delete e.archived[0].outcome],
    ["un Voyage archivé au sort inconnu", (e: any) => (e.archived[0].outcome = "perdu")],
    ["un Voyage archivé sans montant transféré", (e: any) => delete e.archived[1].transferred],
    ["un Voyage archivé sans date d'archivage", (e: any) => delete e.archived[2].archivedAt],
  ])("refuse un état v2 abîmé : %s", (_, abimer) => {
    const e = etatV2();
    abimer(e);
    expect(lire(e)).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it("lit une Recharge sans source comme extérieure, et ignore la source d'un Achat", () => {
    const e = etatV2() as any;
    delete e.trip.entries[1].source;
    e.trip.entries[0].source = "budget";
    e.archived[1].entries[0].source = "exterieur";
    e.archived[0].entries = [{ id: "z", kind: "topup", amount: 1, currency: "CAD", rate: 1, note: "", date: "2026-06-02T16:00:00.000Z" }];
    const lecture = lire(e);
    if (!lecture.ok) throw new Error(lecture.erreur.type);
    expect(lecture.etat.trip!.entries[1].source).toBe("exterieur");
    expect("source" in lecture.etat.trip!.entries[0]).toBe(false);
    expect("source" in lecture.etat.archived[1].entries[0]).toBe(false);
    expect(lecture.etat.archived[0].entries[0].source).toBe("exterieur");
    // La donnée lue n'est pas modifiée.
    expect(e.trip.entries[0].source).toBe("budget");
  });

  it("refuse une version plus récente que l'app", () => {
    expect(lire({ version: 3, budget: {} })).toEqual({ ok: false, erreur: { type: "version-trop-recente", version: 3 } });
    expect(lire({ version: 17 })).toEqual({ ok: false, erreur: { type: "version-trop-recente", version: 17 } });
  });
});

describe("lireTexte (valeur brute du localStorage)", () => {
  it("lit une clé absente comme un état vide, venu de la v1", () => {
    expect(lireTexte(null)).toEqual({ ok: true, version: 1, etat: etatVide() });
  });

  it("lit et migre le JSON d'un Voyage v1 réel", () => {
    const lecture = lireTexte(JSON.stringify(voyageReel));
    expect(lecture.ok && lecture.etat.trip?.name).toBe("Voyage USD");
  });

  it("lit le JSON d'un état v2", () => {
    expect(lireTexte(JSON.stringify(etatV2()))).toEqual({ ok: true, version: 2, etat: etatV2() });
  });

  it.each([
    ["du JSON invalide", "{ start: 2026"],
    ["du JSON tronqué", JSON.stringify(voyageReel).slice(0, 80)],
    ["une chaîne vide", ""],
  ])("refuse %s", (_, texte) => {
    expect(lireTexte(texte)).toEqual({ ok: false, erreur: { type: "illisible" } });
  });

  it("refuse un objet avec une version inconnue", () => {
    expect(lireTexte('{"version":"abc"}')).toEqual({ ok: false, erreur: { type: "version-inconnue" } });
  });
});

describe("filet : une exception pendant la migration", () => {
  it("devient un refus « illisible », sans planter", () => {
    // Une entrée dont la lecture de `date` lève : passe la validation (getter
    // appelé une fois), puis lève pendant la migration.
    const v = copie(voyageReel) as any;
    let appels = 0;
    Object.defineProperty(v.entries[0], "date", {
      enumerable: true,
      get() {
        if (appels++ > 0) throw new RangeError("date abîmée");
        return "2026-11-02T19:03:44.512Z";
      },
    });
    let lecture: unknown;
    expect(() => (lecture = lire(v))).not.toThrow();
    expect(appels).toBeGreaterThan(1); // la migration a bien rencontré l'exception
    expect(lecture).toEqual({ ok: false, erreur: { type: "illisible" } });
  });
});
