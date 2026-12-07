import { describe, expect, it } from "vitest";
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
