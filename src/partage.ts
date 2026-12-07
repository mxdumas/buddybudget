// Envoi d'un fichier hors du téléphone : la feuille de partage Android
// (Web Share avec fichier), ou à défaut un téléchargement.

/** `annule` : le parent a fermé la feuille de partage ; rien n'a été envoyé. */
export type Issue = "partage" | "telecharge" | "annule";

/**
 * À appeler directement dans le geste du parent, sans `await` avant :
 * `navigator.share` exige une activation récente.
 */
export async function partagerOuTelecharger(
  fichier: File,
  telecharger: (fichier: File) => void = telechargerFichier,
): Promise<Issue> {
  if (typeof navigator.share === "function" && navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] });
      return "partage";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "annule";
      // Tout autre échec : on se rabat sur le téléchargement.
    }
  }
  telecharger(fichier);
  return "telecharge";
}

export function telechargerFichier(fichier: File): void {
  const url = URL.createObjectURL(fichier);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = fichier.name;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
