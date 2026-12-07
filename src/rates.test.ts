import { describe, expect, it } from "vitest";
import type { Trip } from "./budget";
import { rafraichirTaux } from "./rates";

const voyage = (): Trip => ({
  start: "2026-11-20",
  end: "2026-12-14",
  initialBudget: 600,
  local: "CAD",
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
    expect(await rafraichirTaux(() => t, async () => 0.72, quand)).toBe("ok");
    expect(t.rate).toEqual({ value: 0.72, fetchedAt: "2026-12-07T15:00:00.000Z", manual: false });
  });

  it("abandonne si le Voyage a été remplacé pendant la récupération (Restauration)", async () => {
    const avant = voyage();
    const apres = voyage();
    let courant: Trip | null = avant;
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
