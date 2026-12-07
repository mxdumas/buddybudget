import { afterEach, describe, expect, it, vi } from "vitest";
import { partagerOuTelecharger, type Issue } from "./partage";
import { fichierDeSauvegarde } from "./sauvegarde";
import { sauvegarder } from "./sauvegarder";

const maintenant = new Date("2026-12-07T15:04:05.678Z");
const fichier = fichierDeSauvegarde(null, maintenant);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sauvegarder", () => {
  it.each<[Issue, boolean]>([
    ["partage", true],
    ["telecharge", true],
    ["annule", false],
  ])("issue %s : la Sauvegarde est notée = %s", async (issue, notee) => {
    const noter = vi.fn();
    expect(await sauvegarder(fichier, maintenant, noter, async () => issue)).toBe(issue);
    if (notee) expect(noter).toHaveBeenCalledWith(maintenant);
    else expect(noter).not.toHaveBeenCalled();
  });

  it("passe à la feuille de partage un .txt en text/plain", async () => {
    const share = vi.fn(async (_: { files: File[] }) => {});
    vi.stubGlobal("navigator", { canShare: () => true, share });
    const telecharger = vi.fn();
    await sauvegarder(fichier, maintenant, vi.fn(), (f) => partagerOuTelecharger(f, telecharger));
    const partage = share.mock.calls[0][0].files[0];
    expect(partage.name).toMatch(/\.txt$/);
    expect(partage.type).toBe("text/plain");
    expect(telecharger).not.toHaveBeenCalled();
  });
});
