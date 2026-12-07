// Les Voyages archivés : leur ordre d'affichage et leur bilan. Module pur.
//
// Un Voyage archivé est définitif : rien ici ne le modifie.

import { balanceVoyage, budgetInitial, toLocal } from "./budget";
import type { SortBalance, VoyageArchive } from "./format";
import { auCentime } from "./operations";

export interface BilanArchive {
  /** Prélèvement + apport, CAD. */
  budgetInitial: number;
  /** Σ Recharges, CAD, au Taux propre de chaque Recharge (les deux sources). */
  recharges: number;
  /** Σ Achats, CAD, au Taux propre de chaque Achat. */
  achats: number;
  /**
   * Budget initial + Σ Recharges − Σ Achats, arrondie au centime comme à la
   * fin du Voyage (`auCentime`, jamais −0) : égale à `transferred` pour
   * `revenue` et `deficit-reporte`.
   */
  balanceFinale: number;
  outcome: SortBalance;
  /** Ce qui est passé au Budget courant, tel que stocké (0 pour `deficit-laisse`). */
  transferred: number;
  nombreEntrees: number;
}

export function bilanArchive(a: VoyageArchive): BilanArchive {
  let recharges = 0;
  let achats = 0;
  for (const e of a.entries) {
    if (e.kind === "topup") recharges += toLocal(e);
    else achats += toLocal(e);
  }
  return {
    budgetInitial: budgetInitial(a),
    recharges,
    achats,
    // Le même calcul que `terminerVoyage` (`balanceDeFin`), pour retomber sur `transferred`.
    balanceFinale: auCentime(balanceVoyage(a)),
    outcome: a.outcome,
    transferred: a.transferred,
    nombreEntrees: a.entries.length,
  };
}

/**
 * Du plus récent au plus ancien, sur l'instant `archivedAt` ; à instant égal,
 * le dernier archivé d'abord. Rend une nouvelle liste.
 */
export function archivesRecentes(archives: readonly VoyageArchive[]): VoyageArchive[] {
  const instant = (a: VoyageArchive) => Date.parse(a.archivedAt) || 0;
  return [...archives].reverse().sort((x, y) => instant(y) - instant(x));
}
