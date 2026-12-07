import { afterEach, describe, expect, it, vi } from "vitest";
import { money } from "./affichage";

/** Espaces insécables et signe moins typographique ramenés au plus simple. */
const net = (s: string) => s.replace(/[  ]/g, " ").replace("−", "-");

describe("money", () => {
  it("affiche un montant en CAD à la française", () => {
    expect(net(money(1234.5, "CAD"))).toBe("1 234,50 $");
    expect(net(money(-30, "CAD"))).toBe("-30,00 $");
  });

  it("n'affiche jamais « −0,00 $ » : un montant négatif qui s'arrondit à zéro s'affiche 0,00 $", () => {
    expect(net(money(-0.004, "CAD"))).toBe("0,00 $");
    expect(net(money(-0, "CAD"))).toBe("0,00 $");
    expect(net(money(-0.004 * 0.72, "USD"))).toBe("0,00 $ US");
  });

  it("garde le signe dès qu'il reste un centime", () => {
    expect(net(money(-0.005, "CAD"))).toBe("-0,01 $");
  });

  it("échappe sa sortie", () => {
    expect(money(1, "CAD")).not.toMatch(/[<>&"']/);
  });
});

describe("money, repli sans signDisplay « negative » (navigateur avant Chrome 106)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** Un Intl dont NumberFormat lève sur `signDisplay: "negative"`, comme un vieux Chrome. */
  async function moneyAncien() {
    const Vrai = Intl.NumberFormat;
    const Ancien = function (locales?: string | string[], options?: Intl.NumberFormatOptions) {
      if (options?.signDisplay === "negative") throw new RangeError("signDisplay");
      return new Vrai(locales, options);
    };
    vi.stubGlobal("Intl", Object.assign(Object.create(Intl), { NumberFormat: Ancien }));
    vi.resetModules();
    return (await import("./affichage")).money;
  }

  it("money(-0.004, \"CAD\") rend « 0,00 $ »", async () => {
    const m = await moneyAncien();
    expect(net(m(-0.004, "CAD"))).toBe("0,00 $");
    expect(net(m(-0, "CAD"))).toBe("0,00 $");
  });

  it("garde les autres montants tels quels", async () => {
    const m = await moneyAncien();
    expect(net(m(-0.005, "CAD"))).toBe("-0,01 $");
    expect(net(m(-30, "CAD"))).toBe("-30,00 $");
    expect(net(m(1234.5, "CAD"))).toBe("1 234,50 $");
  });

  it("vaut aussi pour une devise à 0 décimale", async () => {
    const m = await moneyAncien();
    const jpy = "JPY" as unknown as Parameters<typeof m>[1];
    expect(net(m(-0.4, jpy))).not.toMatch(/-/);
    expect(net(m(-0.6, jpy))).toMatch(/^-1/);
  });
});
