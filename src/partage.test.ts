import { afterEach, describe, expect, it, vi } from "vitest";
import { partagerOuTelecharger } from "./partage";

const fichier = new File(['{"app":"buddybudget"}'], "buddybudget-2026-12-07.json", {
  type: "application/json",
});

const navigateur = (nav: Record<string, unknown>) => vi.stubGlobal("navigator", nav);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("partagerOuTelecharger", () => {
  it("ouvre la feuille de partage avec le fichier", async () => {
    const share = vi.fn(async () => {});
    navigateur({ canShare: () => true, share });
    const telecharger = vi.fn();
    expect(await partagerOuTelecharger(fichier, telecharger)).toBe("partage");
    expect(share).toHaveBeenCalledWith({ files: [fichier] });
    expect(telecharger).not.toHaveBeenCalled();
  });

  it("ne télécharge rien quand le parent annule le partage", async () => {
    navigateur({
      canShare: () => true,
      share: async () => {
        throw new DOMException("Annulé", "AbortError");
      },
    });
    const telecharger = vi.fn();
    expect(await partagerOuTelecharger(fichier, telecharger)).toBe("annule");
    expect(telecharger).not.toHaveBeenCalled();
  });

  it("télécharge quand le partage échoue autrement", async () => {
    navigateur({
      canShare: () => true,
      share: async () => {
        throw new DOMException("Refusé", "NotAllowedError");
      },
    });
    const telecharger = vi.fn();
    expect(await partagerOuTelecharger(fichier, telecharger)).toBe("telecharge");
    expect(telecharger).toHaveBeenCalledWith(fichier);
  });

  it("télécharge quand le partage de fichiers manque", async () => {
    const share = vi.fn();
    navigateur({ canShare: () => false, share });
    const telecharger = vi.fn();
    expect(await partagerOuTelecharger(fichier, telecharger)).toBe("telecharge");
    expect(share).not.toHaveBeenCalled();
    expect(telecharger).toHaveBeenCalledWith(fichier);
  });

  it("télécharge quand Web Share n'existe pas du tout", async () => {
    navigateur({});
    const telecharger = vi.fn();
    expect(await partagerOuTelecharger(fichier, telecharger)).toBe("telecharge");
    expect(telecharger).toHaveBeenCalledWith(fichier);
  });
});
