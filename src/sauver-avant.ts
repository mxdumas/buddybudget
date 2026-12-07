// « Sauvegarder d'abord », facultatif, dans une confirmation qui remplace ou
// efface des données (Restauration, suppression du Voyage actif). Le geste est
// celui de l'écran ⚙ : il est passé par l'appelant.

import { esc } from "./html";
import { type Issue } from "./partage";

/** Le bouton et sa ligne d'état, à placer dans la confirmation. */
export const htmlSauverAvant = (detail: string): string => `
  <div class="stack serre">
    <button type="button" id="sauver-avant">Sauvegarder d'abord</button>
    <span class="hint" id="etat-sauver">${esc(detail)}</span>
  </div>`;

/**
 * Branche le bouton : `faire` est le geste Sauvegarder (à appeler sans
 * attendre, dans le geste du parent). Pendant l'envoi, le bouton et
 * `confirmer` sont inactifs. Réussie, la Sauvegarde le dit et le bouton reste
 * inactif ; annulée, rien n'a été envoyé.
 */
export function brancherSauverAvant(
  racine: ParentNode,
  confirmer: HTMLButtonElement,
  faire: () => Promise<Issue | undefined>,
  enCours: () => boolean,
): void {
  const bouton = racine.querySelector<HTMLButtonElement>("#sauver-avant");
  const etat = racine.querySelector<HTMLElement>("#etat-sauver");
  if (!bouton || !etat) return;
  bouton.addEventListener("click", async () => {
    const promesse = faire();
    bouton.disabled = confirmer.disabled = enCours();
    let issue: Issue | undefined;
    try {
      issue = await promesse;
    } finally {
      bouton.disabled = confirmer.disabled = false;
    }
    if (issue === "partage" || issue === "telecharge") {
      bouton.disabled = true;
      etat.textContent = "Sauvegarde faite.";
    } else if (issue === "annule") {
      etat.textContent = "Sauvegarde annulée : rien n'a été envoyé.";
    }
  });
}
