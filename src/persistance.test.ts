import { afterEach, describe, expect, it, vi } from "vitest";
import { assurerStockagePersistant, etatStockagePersistant } from "./persistance";

const navigateur = (storage: unknown) => vi.stubGlobal("navigator", { storage });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("assurerStockagePersistant", () => {
  it("demande la persistance tant qu'elle n'est pas accordée", async () => {
    const persist = vi.fn(async () => true);
    navigateur({ persisted: async () => false, persist });
    expect(await assurerStockagePersistant()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("ne redemande rien quand elle est déjà accordée", async () => {
    const persist = vi.fn(async () => true);
    navigateur({ persisted: async () => true, persist });
    expect(await assurerStockagePersistant()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("rend faux quand le navigateur refuse", async () => {
    navigateur({ persisted: async () => false, persist: async () => false });
    expect(await assurerStockagePersistant()).toBe(false);
  });

  it.each<[string, unknown]>([
    ["sans navigator.storage", undefined],
    ["sans persist()", { persisted: async () => false }],
    [
      "quand l'API lève",
      {
        persisted: async () => {
          throw new Error("oups");
        },
        persist: async () => true,
      },
    ],
  ])("tolère l'absence de l'API : %s", async (_, storage) => {
    navigateur(storage);
    expect(await assurerStockagePersistant()).toBeUndefined();
  });
});

describe("etatStockagePersistant", () => {
  it("rend l'état sans rien demander", async () => {
    const persist = vi.fn();
    navigateur({ persisted: async () => false, persist });
    expect(await etatStockagePersistant()).toBe(false);
    expect(persist).not.toHaveBeenCalled();
  });

  it("rend undefined sans l'API", async () => {
    navigateur(undefined);
    expect(await etatStockagePersistant()).toBeUndefined();
  });
});
