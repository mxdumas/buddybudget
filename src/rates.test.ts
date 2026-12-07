import { describe, expect, it } from "vitest";
import type { Voyage } from "./format";
import { rafraichirTaux } from "./rates";

const voyage = (): Voyage => ({
  id: "t",
  name: "Voyage USD",
  start: "2026-11-20",
  end: "2026-12-14",
  withdrawal: 0,
  contribution: 600,
  createdAt: "2026-11-20",
  foreign: "USD",
  rate: { value: 0.7, fetchedAt: "2026-12-06T15:42:10.123Z", manual: true },
  entries: [],
});

const quand = new Date("2026-12-07T15:00:00.000Z");

describe("rafraichirTaux", () => {
  it("ne fait rien sans Voyage", async () => {
    expect(await rafraichirTaux(() => null, async () => 1, quand)).toBe("aucun");
  });

  it("met à jour le Taux du Voyage qui l'a demandé", async () => {
    const t = voyage();
    const demandes: string[] = [];
    const recuperer = async (local: string, foreign: string) => (demandes.push(`${local}→${foreign}`), 0.72);
    expect(await rafraichirTaux(() => t, recuperer, quand)).toBe("ok");
    expect(demandes).toEqual(["CAD→USD"]);
    expect(t.rate).toEqual({ value: 0.72, fetchedAt: "2026-12-07T15:00:00.000Z", manual: false });
  });

  it("abandonne si le Voyage a été remplacé pendant la récupération (Restauration)", async () => {
    const avant = voyage();
    const apres = voyage();
    let courant: Voyage | null = avant;
    const resultat = await rafraichirTaux(
      () => courant,
      async () => {
        courant = apres; // une Restauration a lieu pendant l'attente
        return 0.72;
      },
      quand,
    );
    expect(resultat).toBe("perime");
    expect(avant.rate.value).toBe(0.7);
    expect(apres.rate.value).toBe(0.7);
  });

  it("laisse remonter l'échec de la récupération", async () => {
    const t = voyage();
    await expect(rafraichirTaux(() => t, async () => Promise.reject(new Error("réseau")), quand)).rejects.toThrow();
    expect(t.rate.value).toBe(0.7);
  });
});
