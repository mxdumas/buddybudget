import { describe, expect, it } from "vitest";
import { etatVide, type EtatV2, type Voyage } from "./format";
import { ajouterEntreeBudget } from "./operations";
import { rafraichirTaux } from "./rates";

const voyage = (over: Partial<Voyage> = {}): Voyage => ({
  id: "t",
  name: "Voyage USD",
  start: "2026-11-20",
  end: "2026-12-14",
  withdrawal: 0,
  contribution: 600,
  createdAt: "2026-11-20T15:00:00.000Z",
  foreign: "USD",
  rate: { value: 0.7, fetchedAt: "2026-12-06T15:42:10.123Z", manual: true },
  entries: [],
  ...over,
});

const avec = (trip: Voyage | null): EtatV2 => ({ ...etatVide(), trip });
const quand = new Date("2026-12-07T15:00:00.000Z");
const figer = (e: EtatV2) => JSON.parse(JSON.stringify(e));

describe("rafraichirTaux", () => {
  it("ne fait rien sans Voyage", async () => {
    expect(await rafraichirTaux(() => avec(null), async () => 1, quand)).toBe("aucun");
  });

  it("rend l'état avec le Taux récupéré, sans toucher l'état d'origine", async () => {
    const etat = avec(voyage());
    const copie = figer(etat);
    const demandes: string[] = [];
    const recuperer = async (local: string, foreign: string) => (demandes.push(`${local}→${foreign}`), 0.72);
    const r = await rafraichirTaux(() => etat, recuperer, quand);
    expect(demandes).toEqual(["CAD→USD"]);
    if (typeof r === "string") throw new Error(r);
    expect(r.trip!.rate).toEqual({ value: 0.72, fetchedAt: "2026-12-07T15:00:00.000Z", manual: false });
    expect(etat).toEqual(copie);
  });

  it("s'applique au dernier état, pas à celui du début de l'attente", async () => {
    let etat = avec(voyage());
    const r = await rafraichirTaux(
      () => etat,
      async () => {
        // Le parent enregistre un Achat pendant l'attente.
        etat = ajouterEntreeBudget(etat, { id: "a", kind: "purchase", amount: 5, note: "", date: quand.toISOString() });
        return 0.72;
      },
      quand,
    );
    if (typeof r === "string") throw new Error(r);
    expect(r.budget.entries).toHaveLength(1);
    expect(r.trip!.rate.value).toBe(0.72);
  });

  it.each([
    ["remplacé par un autre Voyage (Restauration)", voyage({ id: "autre" })],
    ["changé de devise", voyage({ foreign: "EUR" })],
    ["disparu", null],
    ["changé de Taux (saisi à la main)", voyage({ rate: { value: 0.71, fetchedAt: "2026-12-07T14:59:00.000Z", manual: true } })],
    ["re-daté (même valeur)", voyage({ rate: { value: 0.7, fetchedAt: "2026-12-07T14:59:00.000Z", manual: true } })],
  ])("abandonne si le Voyage a été %s pendant la récupération", async (_, apres) => {
    let etat = avec(voyage());
    const resultat = await rafraichirTaux(
      () => etat,
      async () => {
        etat = avec(apres);
        return 0.72;
      },
      quand,
    );
    expect(resultat).toBe("perime");
    expect(etat.trip).toBe(apres);
  });

  it("laisse remonter l'échec de la récupération", async () => {
    const etat = avec(voyage());
    await expect(rafraichirTaux(() => etat, async () => Promise.reject(new Error("réseau")), quand)).rejects.toThrow();
    expect(etat.trip!.rate.value).toBe(0.7);
  });
});
