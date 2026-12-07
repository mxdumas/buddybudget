// Le geste Sauvegarder : envoyer le fichier, puis noter la date si l'envoi a eu lieu.

import { partagerOuTelecharger, type Issue } from "./partage";

/**
 * Partagée ou téléchargée, la Sauvegarde compte et sa date est notée ;
 * annulée par le parent, rien n'est noté.
 * À appeler directement dans le geste du parent, sans `await` avant.
 */
export async function sauvegarder(
  fichier: File,
  quand: Date,
  noter: (quand: Date) => void,
  envoyer: (fichier: File) => Promise<Issue> = partagerOuTelecharger,
): Promise<Issue> {
  const issue = await envoyer(fichier);
  if (issue !== "annule") noter(quand);
  return issue;
}
