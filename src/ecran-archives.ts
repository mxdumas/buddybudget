// Onglet Archives : la liste des Voyages archivés, du plus récent au plus
// ancien, et la fiche d'un Voyage archivé, en lecture seule (bilan, sort de la
// Balance, entrées qu'on ne peut pas toucher).
//
// Un Voyage archivé est définitif : cet écran n'écrit jamais rien. Il ne
// reçoit d'ailleurs ni `appliquer` ni `persister`.

import { fmtDate, LIBELLES_ENTREE, money } from "./affichage";
import { archivesRecentes, bilanArchive, type BilanArchive } from "./archives";
import { toLocal } from "./budget";
import { LOCAL, type VoyageArchive } from "./format";
import { esc } from "./html";

export interface ContexteArchives {
  zone: HTMLElement;
  archives: readonly VoyageArchive[];
  /** L'id du Voyage archivé dont la fiche est ouverte, sinon `null` (la liste). */
  fiche: string | null;
  /** Ouvre une fiche (`id`) ou revient à la liste (`null`), sans rien écrire. */
  ouvrir: (id: string | null) => void;
}

/** Un jour AAAA-MM-JJ ou un instant ISO, avec l'année : « 14 déc. 2026 ». */
const avecAnnee = (iso: string) =>
  esc(
    new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-CA", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  );

const dates = (a: VoyageArchive) => `${fmtDate(a.start)} → ${avecAnnee(a.end)}`;
const pluriel = (n: number, mot: string) => `${esc(n)} ${mot}${n > 1 ? "s" : ""}`;

export function renderArchives(ctx: ContexteArchives): void {
  const a = ctx.fiche === null ? undefined : ctx.archives.find((x) => x.id === ctx.fiche);
  if (a) renderFiche(ctx, a);
  else renderListe(ctx);
}

// ---------- liste ----------

function renderListe(ctx: ContexteArchives) {
  const liste = archivesRecentes(ctx.archives);
  if (liste.length === 0) {
    ctx.zone.innerHTML = `
      <section class="card stack vide">
        <h2>Aucun voyage archivé</h2>
        <p class="hint">Un Voyage terminé arrive ici, avec son bilan, en lecture seule.</p>
      </section>`;
    return;
  }
  ctx.zone.innerHTML = `
    <h2 class="titre-onglet">Voyages archivés</h2>
    <ul class="card list archives">
      ${liste
        .map((v, i) => {
          const b = bilanArchive(v);
          return `
          <li><button type="button" class="entry archive" data-archive="${esc(i)}">
            <div>
              <span class="note">${esc(v.name)}</span>
              <span class="hint">${dates(v)}</span>
            </div>
            <div class="amt">
              <span class="${b.balanceFinale < 0 ? "neg" : ""}">${money(b.balanceFinale, LOCAL)}</span>
              <span class="hint">${pluriel(b.nombreEntrees, "entrée")}</span>
            </div>
          </button></li>`;
        })
        .join("")}
    </ul>`;
  ctx.zone.querySelectorAll<HTMLElement>("[data-archive]").forEach((li) =>
    li.addEventListener("click", () => {
      const v = liste[Number(li.dataset.archive)];
      if (v) ctx.ouvrir(v.id);
    }),
  );
}

// ---------- fiche ----------

/** Le sort de la Balance, en une phrase. Le montant passé au Budget courant est celui stocké (`transferred`). */
function sortDeLaBalance(b: BilanArchive): string {
  switch (b.outcome) {
    case "revenue":
      return `Revenue au Budget courant : <strong>${money(b.transferred, LOCAL)}</strong>`;
    case "deficit-reporte":
      return `Déficit de <strong>${money(Math.abs(b.transferred), LOCAL)}</strong> reporté sur le Budget courant`;
    case "deficit-laisse":
      return `Déficit de <strong>${money(Math.abs(b.balanceFinale), LOCAL)}</strong> laissé au voyage : le Budget courant n'a pas bougé`;
  }
}

function renderFiche(ctx: ContexteArchives, a: VoyageArchive) {
  const b = bilanArchive(a);
  const entrees = [...a.entries].reverse().sort((x, y) => (Date.parse(y.date) || 0) - (Date.parse(x.date) || 0));
  const lignes = entrees.length
    ? entrees
        .map((e) => {
          const signe = e.kind === "purchase" ? "−" : "+";
          const source = e.kind === "topup" ? ` · ${e.source === "budget" ? "du Budget courant" : "extérieur"}` : "";
          return `
          <li class="entry fige ${esc(e.kind)}">
            <div>
              <span class="note">${esc(e.note) || esc(LIBELLES_ENTREE[e.kind].nom)}</span>
              <span class="hint">${fmtDate(e.date)}${esc(source)}</span>
            </div>
            <div class="amt">
              <span>${signe} ${money(e.amount, e.currency)}</span>
              ${e.currency !== LOCAL ? `<span class="hint">${money(toLocal(e), LOCAL)}</span>` : ""}
            </div>
          </li>`;
        })
        .join("")
    : `<li class="empty">Aucune entrée.</li>`;

  ctx.zone.innerHTML = `
    <button class="lien" id="retour-archives">‹ Voyages archivés</button>
    <p class="bandeau-archive" role="note">archivé le ${avecAnnee(a.archivedAt)} · lecture seule</p>
    <section class="voyage-entete">
      <h2>${esc(a.name)}</h2>
      <span class="hint">${dates(a)}</span>
    </section>
    <section class="card bilan">
      <dl>
        <div><dt>Budget initial</dt><dd>${money(b.budgetInitial, LOCAL)}</dd></div>
        ${
          a.withdrawal
            ? `<div class="detail"><dt>prélèvement + apport</dt><dd>${money(a.withdrawal, LOCAL)} + ${money(a.contribution, LOCAL)}</dd></div>`
            : ""
        }
        <div><dt>Recharges</dt><dd>+ ${money(b.recharges, LOCAL)}</dd></div>
        <div><dt>Achats</dt><dd>− ${money(b.achats, LOCAL)}</dd></div>
        <div class="total ${b.balanceFinale < 0 ? "neg" : ""}"><dt>Balance finale</dt><dd id="balance-finale">${money(b.balanceFinale, LOCAL)}</dd></div>
      </dl>
      <p class="hint">En ${esc(LOCAL)}, au taux de chaque entrée. Montants arrondis au centime.</p>
      <p class="sort" id="sort-balance">${sortDeLaBalance(b)}</p>
    </section>
    <ul class="card list">${lignes}</ul>`;

  ctx.zone.querySelector("#retour-archives")!.addEventListener("click", () => ctx.ouvrir(null));
}
