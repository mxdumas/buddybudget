// Petits utilitaires d'affichage, partagés par les écrans.
// `money` et `fmtDate` servent dans du HTML : leur sortie est déjà échappée.

import { esc } from "./html";
import { jourLocal } from "./jour";
import type { Currency } from "./format";

export const todayYmd = () => jourLocal(new Date());

/** Un formateur par devise, créé une fois. */
const formateurs = new Map<Currency, (n: number) => string>();

/**
 * `signDisplay: "negative"` n'affiche le signe moins que si le montant arrondi
 * est négatif. Avant Chrome 106, cette option lève une RangeError : repli sans
 * elle, qui ramène à 0 tout montant dont l'écriture ne porte que des zéros
 * (valable quel que soit le nombre de décimales de la devise).
 */
function formateur(c: Currency): (n: number) => string {
  let f = formateurs.get(c);
  if (f) return f;
  try {
    const nf = new Intl.NumberFormat("fr-CA", { style: "currency", currency: c, signDisplay: "negative" });
    f = (n) => nf.format(n);
  } catch {
    const nf = new Intl.NumberFormat("fr-CA", { style: "currency", currency: c });
    const estZero = (n: number) =>
      nf
        .formatToParts(n)
        .every((p) => (p.type !== "integer" && p.type !== "fraction") || /^0*$/.test(p.value));
    f = (n) => nf.format(estZero(n) ? 0 : n);
  }
  formateurs.set(c, f);
  return f;
}

/**
 * Un montant arrondi au centime par Intl, sans jamais « −0,00 $ » : −0,004 $
 * (ou −0) s'affiche 0,00 $. Pour la couleur rouge, tester `auCentime(n) < 0`
 * (operations.ts), qui suit le même arrondi.
 */
export const money = (n: number, c: Currency) => esc(formateur(c)(n));

/** Une date AAAA-MM-JJ (lue à midi local) ou ISO 8601. */
export const fmtDate = (iso: string, withTime = false) =>
  esc(
    new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-CA", {
      day: "numeric",
      month: "short",
      ...(withTime && iso.length > 10 ? { hour: "2-digit", minute: "2-digit" } : {}),
    }),
  );

export const parseAmount = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));

/** Libellés d'un Achat ou d'une Recharge, accordés (« Modifier l'achat », « Supprimer cette recharge ? »). */
export const LIBELLES_ENTREE: Record<"purchase" | "topup", { nom: string; defini: string; demonstratif: string }> = {
  purchase: { nom: "Achat", defini: "l'achat", demonstratif: "cet achat" },
  topup: { nom: "Recharge", defini: "la recharge", demonstratif: "cette recharge" },
};
