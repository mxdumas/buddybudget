// Les Voyages archivés : leur ordre d'affichage et leur bilan. Module pur.
//
// Un Voyage archivé est définitif : rien ici ne le modifie.

import { auCentimeSur } from "./argent";
import { balanceVoyage, budgetInitial, enCAD } from "./budget";
import type { SortBalance, VoyageArchive } from "./format";

export interface BilanArchive {
  /** Prélèvement + apport, CAD. */
  budgetInitial: number;
  /** Σ Recharges, CAD, au Taux propre de chaque Recharge (les deux sources ; celles du Budget courant au montant de leur Transfert). */
  recharges: number;
  /** Σ Achats, CAD, au Taux propre de chaque Achat. */
  achats: number;
  /**
   * Budget initial + Σ Recharges − Σ Achats, arrondie au centime comme à la
   * fin du Voyage (`auCentime`, jamais −0 ; non finie, rendue telle quelle) : égale à `transferred` pour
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
    if (e.kind === "topup") recharges += enCAD(e);
    else achats += enCAD(e);
  }
  return {
    budgetInitial: budgetInitial(a),
    recharges,
    achats,
    // Le même calcul que `terminerVoyage` (`balanceDeFin`), pour retomber sur `transferred`.
    balanceFinale: auCentimeSur(balanceVoyage(a)),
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
