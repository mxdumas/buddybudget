// Échappement HTML : toute valeur interpolée dans du HTML ou un attribut passe
// par `esc`. Les données peuvent venir d'une Sauvegarde fabriquée (un id, une
// note…) : la validation les accepte telles quelles, l'affichage les neutralise.

const ENTITES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (valeur: unknown): string => String(valeur).replace(/[&<>"']/g, (ch) => ENTITES[ch]);
