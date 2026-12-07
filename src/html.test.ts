import { describe, expect, it } from "vitest";
import { esc } from "./html";

describe("esc", () => {
  it("neutralise un id d'entrée piégé, dans un attribut comme dans du texte", () => {
    const id = `"><img src=x onerror=localStorage.clear()>`;
    expect(esc(id)).toBe("&quot;&gt;&lt;img src=x onerror=localStorage.clear()&gt;");
    expect(esc("l'été & <b>")).toBe("l&#39;été &amp; &lt;b&gt;");
  });

  it("accepte toute valeur (nombre, undefined)", () => {
    expect(esc(12.5)).toBe("12.5");
    expect(esc(undefined)).toBe("undefined");
  });

  it("laisse intact un texte ordinaire", () => {
    expect(esc("a3d9e7f0-5b62-4f18-8c2d-7e4a1b9c3d22")).toBe("a3d9e7f0-5b62-4f18-8c2d-7e4a1b9c3d22");
  });
});
