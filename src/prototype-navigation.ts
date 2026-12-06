// VERDICT (2026-12-06) : variante A (onglets) retenue. Nom du Voyage obligatoire ; prélèvement au-delà du Budget courant permis avec avertissement ; Transferts mêlés à la liste avec l'icône ⇄.
// PROTOTYPE jetable (BUD.04) : trois variantes de navigation entre le Budget courant,
// le Voyage actif et les Voyages archivés, switchables par ?variant=A|B|C (barre jaune, ou ← →).
// Scénarios par ?scenario=actif|aucun|deficit. Tout est en mémoire : rien n'est lu ni écrit
// dans le localStorage. Données fictives, « aujourd'hui » figé au 2026-12-06.
import "./style.css";
import "./prototype-navigation.css";
import { summarize, toLocal, type Currency, type Entry, type Trip } from "./budget";

const TODAY = "2026-12-06";
const app = document.querySelector<HTMLElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#dialog")!;
const bar = document.querySelector<HTMLElement>("#proto-bar")!;

// ---------- modèle (BUD.01, BUD.02, BUD.03) ----------

type Source = "ext" | "budget";
interface PEntry extends Entry { source?: Source }
interface PTrip extends Trip {
  id: string;
  name: string;
  withdrawal: number; // prélèvement sur le Budget courant (CAD)
  contribution: number; // apport extérieur (CAD)
  createdAt: string;
  entries: PEntry[];
  archive?: { endedAt: string; returned: number | null }; // null : déficit laissé au Voyage
}
interface BEntry { id: string; kind: "purchase" | "topup"; amount: number; note: string; date: string }
interface Transfer { tripId: string; amount: number; date: string; what: string }
interface State { opening: number; entries: BEntry[]; trips: PTrip[] }

let n = 0;
const id = () => `x${++n}`;
const rate = (value: number) => ({ value, fetchedAt: `${TODAY}T08:00:00`, manual: false });
const te = (kind: Entry["kind"], amount: number, currency: Currency, r: number, note: string, date: string, source?: Source): PEntry =>
  ({ id: id(), kind, amount, currency, rate: r, note, date, source });
const be = (kind: BEntry["kind"], amount: number, note: string, date: string): BEntry => ({ id: id(), kind, amount, note, date });

function trip(p: Omit<PTrip, "id" | "initialBudget" | "local" | "rate"> & { r: number }): PTrip {
  const { r, ...rest } = p;
  return { id: id(), local: "CAD", rate: rate(r), initialBudget: p.withdrawal + p.contribution, ...rest };
}

function scenarioState(sc: string): State {
  const migrated = trip({
    name: "", foreign: "USD", start: "2026-07-05", end: "2026-07-19", r: 0.73, withdrawal: 0, contribution: 400,
    createdAt: "2026-07-01", archive: { endedAt: "2026-12-06", returned: 0 }, // rempli plus bas : toute la Balance revient
    entries: [
      te("purchase", 42, "USD", 0.73, "Souvenirs", "2026-07-07"),
      te("purchase", 18.5, "USD", 0.73, "Crème glacée et arcade", "2026-07-10"),
      te("topup", 50, "CAD", 0.73, "Grand-papa", "2026-07-12"),
      te("purchase", 95, "USD", 0.73, "Chandail de baseball", "2026-07-15"),
    ],
  });
  migrated.archive!.returned = summarize(migrated, TODAY).balanceLocal;
  const boston = trip({
    name: "Boston (fictif)", foreign: "USD", start: "2026-03-08", end: "2026-03-12", r: 0.74, withdrawal: 0, contribution: 150,
    createdAt: "2026-03-01", archive: { endedAt: "2026-03-13", returned: null },
    entries: [te("purchase", 130, "USD", 0.74, "Aquarium", "2026-03-09"), te("purchase", 22, "USD", 0.74, "Bonbons", "2026-03-11")],
  });
  const paris = trip({
    name: "Paris", foreign: "EUR", start: "2026-12-02", end: "2026-12-12", r: 0.66, withdrawal: 100, contribution: 250,
    createdAt: "2026-11-30",
    entries: [
      te("purchase", 24, "EUR", 0.66, "Tour Eiffel (boutique)", "2026-12-03"),
      te("topup", 40, "CAD", 0.66, "", "2026-12-04", "budget"),
      te("purchase", 12.5, "EUR", 0.66, "Crêpes", "2026-12-05"),
      ...(sc === "deficit" ? [te("purchase", 260, "EUR", 0.66, "Console de jeu", "2026-12-05")] : []),
    ],
  });
  return {
    opening: 0,
    entries: [
      be("topup", 20, "Argent de poche", "2026-11-15"),
      be("purchase", 8.5, "Cinéma", "2026-11-22"),
      be("topup", 30, "Anniversaire grand-maman", "2026-11-28"),
      be("purchase", 12, "Livre", "2026-12-03"),
    ],
    trips: sc === "aucun" ? [migrated, boston] : [migrated, boston, paris],
  };
}

// ---------- état du prototype ----------

const params = new URLSearchParams(location.search);
const VARIANTS = ["A", "B", "C"] as const;
type Variant = (typeof VARIANTS)[number];
const NAMES: Record<Variant, string> = { A: "Onglets", B: "Accueil", C: "Portefeuille" };
let variant: Variant = (VARIANTS as readonly string[]).includes(params.get("variant") ?? "") ? (params.get("variant") as Variant) : "A";
let scenario = params.get("scenario") ?? "actif";
let state = scenarioState(scenario);
type Nav = { screen: "budget" | "trip" | "archives" } | { screen: "archive"; id: string };
const sp = params.get("screen");
let nav: Nav =
  sp === "trip" || sp === "archives" ? { screen: sp }
  : sp === "archive" ? { screen: "archive", id: state.trips.find((t) => t.archive)!.id }
  : { screen: "budget" };

function setUrl() {
  const p = new URLSearchParams({ variant, scenario });
  history.replaceState(null, "", `?${p}`);
}

// ---------- calculs ----------

const active = () => state.trips.find((t) => !t.archive);
const archived = () => state.trips.filter((t) => t.archive).sort((a, b) => b.end.localeCompare(a.end));
const tripById = (tid: string) => state.trips.find((t) => t.id === tid)!;
const tripSum = (t: PTrip) => summarize(t, TODAY);

function transfers(): Transfer[] {
  const out: Transfer[] = [];
  for (const t of state.trips) {
    if (t.withdrawal > 0) out.push({ tripId: t.id, amount: -t.withdrawal, date: t.createdAt, what: "Prélèvement" });
    for (const e of t.entries)
      if (e.kind === "topup" && e.source === "budget")
        out.push({ tripId: t.id, amount: -toLocal(t, e), date: e.date, what: "Recharge du voyage" });
    if (t.archive && t.archive.returned !== null)
      out.push({ tripId: t.id, amount: t.archive.returned, date: t.archive.endedAt, what: t.archive.returned >= 0 ? "Retour de la Balance" : "Déficit reporté" });
  }
  return out;
}

function budgetBalance() {
  let b = state.opening;
  for (const e of state.entries) b += e.kind === "topup" ? e.amount : -e.amount;
  for (const t of transfers()) b += t.amount;
  return b;
}

// ---------- format ----------

const money = (v: number, c: Currency = "CAD") => new Intl.NumberFormat("fr-CA", { style: "currency", currency: c }).format(v);
const signed = (v: number, c: Currency = "CAD") => `${v < 0 ? "−" : "+"} ${money(Math.abs(v), c)}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const fmtDate = (ymd: string, year = false) =>
  new Date(`${ymd.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
const tripName = (t: PTrip) => esc(t.name) || `Voyage ${t.foreign}`;
const tripDates = (t: PTrip) => `${fmtDate(t.start)} → ${fmtDate(t.end, true)}`;
const parseAmount = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));

// ---------- vues partagées ----------

function budgetBalanceCard() {
  const b = budgetBalance();
  return `<section class="card balance ${b < 0 ? "neg" : ""}">
    <span class="label">Budget courant</span>
    <div class="big">${money(b)}</div>
  </section>`;
}

function budgetBody() {
  type Row = { date: string; html: string };
  const rows: Row[] = [
    ...state.entries.map((e) => ({
      date: e.date,
      html: `<li class="entry ${e.kind}" data-act="edit-b" data-id="${e.id}">
        <div><span class="note">${esc(e.note) || (e.kind === "purchase" ? "Achat" : "Recharge")}</span><span class="hint">${fmtDate(e.date)}</span></div>
        <div class="amt"><span>${e.kind === "purchase" ? "−" : "+"} ${money(e.amount)}</span></div></li>`,
    })),
    ...transfers().map((t) => ({
      date: t.date,
      html: `<li class="entry transfer" data-act="transfer" data-trip="${t.tripId}">
        <div><span class="note">Transfert · ${tripName(tripById(t.tripId))}</span><span class="hint">${t.what} · ${fmtDate(t.date)}</span></div>
        <div class="amt"><span>${signed(t.amount)}</span></div></li>`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="actions">
      <button class="primary" data-act="add-b-purchase">+ Achat</button>
      <button data-act="add-b-topup">+ Recharge</button>
    </div>
    <ul class="card list">${rows.map((r) => r.html).join("")}
      <li class="entry opening" data-act="edit-opening"><div><span class="note">Solde de départ</span></div><div class="amt"><span>${money(state.opening)}</span></div></li>
    </ul>`;
}

function perDay(t: PTrip) {
  const s = tripSum(t);
  const r = t.rate.value;
  const both = (l: number) => `${money(l * r, t.foreign)} <small>${money(l)}</small>`;
  if (s.phase === "after") return `<p class="label">Voyage terminé. ${s.balanceLocal < 0 ? "Dépassement" : "Reste"} : ${money(Math.abs(s.balanceLocal))}</p>`;
  const rem = s.remainingPerDayLocal ?? 0;
  return `<div class="perday">
      <div><span class="label">Prévu / jour</span><strong>${both(s.plannedPerDayLocal)}</strong></div>
      <div class="${rem < s.plannedPerDayLocal ? "neg" : ""}"><span class="label">${s.phase === "before" ? "Dispo / jour" : "Reste / jour"}</span><strong>${both(rem)}</strong></div>
    </div>
    <p class="hint">${s.phase === "before" ? `Départ le ${fmtDate(t.start)} · ${s.days} jours` : `${s.remainingDays} jours restants sur ${s.days}`}</p>`;
}

function tripEntries(t: PTrip, readOnly: boolean) {
  const list = [...t.entries].sort((a, b) => b.date.localeCompare(a.date));
  return `<ul class="card list">${
    list.length
      ? list.map((e) => {
          const other = e.currency === t.local ? t.foreign : t.local;
          const otherAmt = e.currency === t.local ? e.amount * e.rate : toLocal(t, e);
          const src = e.kind === "topup" ? `<span class="tag">${e.source === "budget" ? "du Budget courant" : "extérieur"}</span>` : "";
          return `<li class="entry ${e.kind}" ${readOnly ? 'style="cursor:default"' : `data-act="edit-t" data-id="${e.id}"`}>
            <div><span class="note">${esc(e.note) || (e.kind === "purchase" ? "Achat" : "Recharge")}${src}</span><span class="hint">${fmtDate(e.date)}</span></div>
            <div class="amt"><span>${e.kind === "purchase" ? "−" : "+"} ${money(e.amount, e.currency)}</span><span class="hint">${money(otherAmt, other)}</span></div></li>`;
        }).join("")
      : `<li class="empty">Aucune dépense pour l'instant.</li>`
  }</ul>`;
}

function tripBody(t: PTrip, withBalance: boolean) {
  const s = tripSum(t);
  const neg = s.balanceLocal < 0;
  return `${withBalance
      ? `<section class="card balance ${neg ? "neg" : ""}">
          <span class="label">Balance · ${tripName(t)}</span>
          <div class="big">${money(s.balanceForeign, t.foreign)}</div>
          <div class="sub">${money(s.balanceLocal)}</div>${perDay(t)}</section>`
      : `<section class="card">${perDay(t)}</section>`}
    <div class="funding"><span>Budget initial ${money(t.initialBudget)} : ${money(t.withdrawal)} du Budget courant + ${money(t.contribution)} d'apport</span><button data-act="funding">Modifier</button></div>
    <div class="actions">
      <button class="primary" data-act="add-t-purchase">+ Achat</button>
      <button data-act="add-t-topup">+ Recharge</button>
    </div>
    ${tripEntries(t, false)}
    <section class="card rate"><div><span class="label">Taux</span><strong>1 CAD = ${t.rate.value.toFixed(4)} ${t.foreign}</strong></div><button disabled>Modifier</button></section>
    <button class="danger" data-act="end-trip">Terminer le voyage</button>`;
}

function archiveBody(t: PTrip) {
  let topups = 0, purchases = 0;
  for (const e of t.entries) e.kind === "topup" ? (topups += toLocal(t, e)) : (purchases += toLocal(t, e));
  const bal = t.initialBudget + topups - purchases;
  const a = t.archive!;
  const fate = a.returned === null ? "Déficit laissé au voyage : le Budget courant n'a pas bougé."
    : a.returned >= 0 ? `${money(a.returned)} revenus au Budget courant.` : `Déficit de ${money(-a.returned)} reporté sur le Budget courant.`;
  return `<div class="ro-banner">Voyage archivé le ${fmtDate(a.endedAt, true)} · lecture seule</div>
    <section class="card stack">
      <div><span class="label">${tripName(t)}</span><span class="hint">${tripDates(t)} · ${t.foreign}</span></div>
      <div class="bilan">
        <span>Budget initial</span><span>${money(t.initialBudget)}</span>
        <span>Recharges</span><span>+ ${money(topups)}</span>
        <span>Achats</span><span>− ${money(purchases)}</span>
        <span class="tot">Balance finale</span><span class="tot ${bal < 0 ? "warn" : ""}">${money(bal)}</span>
      </div>
      <span class="hint">${fate}</span>
    </section>
    ${tripEntries(t, true)}`;
}

function archiveList() {
  const list = archived();
  return `<ul class="card list">${list.map((t) => {
    const s = tripSum(t);
    return `<li class="arch-item" data-act="go-archive" data-id="${t.id}">
      <div><span class="note">${tripName(t)}</span><span class="hint">${tripDates(t)}</span></div>
      <div class="amt"><span class="${s.balanceLocal < 0 ? "warn" : ""}">${money(s.balanceLocal)}</span><span class="hint">${t.entries.length} entrées</span></div></li>`;
  }).join("") || `<li class="empty">Aucun voyage archivé.</li>`}</ul>`;
}

const noTrip = () => `<section class="card empty-card">
    <span class="label">Aucun voyage en cours</span>
    <span class="hint">Le Budget courant : ${money(budgetBalance())}</span>
    <button class="primary" data-act="create-trip">Créer un voyage</button></section>`;

// ---------- variante A : onglets ----------

function shellA() {
  const t = active();
  const tab = nav.screen === "archive" ? "archives" : nav.screen;
  let title = "Budget courant", body = "";
  if (nav.screen === "budget") body = budgetBalanceCard() + budgetBody();
  else if (nav.screen === "trip") { title = t ? tripName(t) : "Voyage"; body = t ? tripBody(t, true) : noTrip(); }
  else if (nav.screen === "archives") { title = "Voyages archivés"; body = archiveList(); }
  else { title = "Voyage archivé"; body = `<button class="back" data-act="go-archives">‹ Voyages archivés</button>` + archiveBody(tripById((nav as { id: string }).id)); }
  const btn = (k: string, icon: string, label: string, extra = "") =>
    `<button class="${tab === k ? "on" : ""}" data-act="go-${k}"><b>${icon}</b>${label}${extra}</button>`;
  return `<header class="top"><h1>${title}</h1>${nav.screen === "trip" && t ? `<span class="hint">${tripDates(t)}</span>` : ""}</header>
    ${body}
    <nav class="tabs">${btn("budget", "◉", "Budget")}${btn("trip", "✈", t ? "Voyage" : "Voyage", t ? ' <span class="dot"></span>' : "")}${btn("archives", "▤", "Archives")}</nav>`;
}

// ---------- variante B : accueil + bandeau ----------

function shellB() {
  const t = active();
  if (nav.screen === "budget") {
    let head = `<button class="plan" data-act="create-trip">+ Planifier un voyage</button>`;
    if (t) {
      const s = tripSum(t);
      head = `<section class="banner ${s.balanceLocal < 0 ? "neg" : ""}" data-act="go-trip">
        <div><span class="label">✈ ${tripName(t)} · ${s.phase === "during" ? `jour ${s.days - s.remainingDays + 1} sur ${s.days}` : s.phase === "before" ? `départ le ${fmtDate(t.start)}` : "terminé, à clôturer"}</span>
        <strong>${money(s.balanceForeign, t.foreign)}</strong>
        <span class="hint">Reste / jour ${money((s.remainingPerDayLocal ?? 0) * t.rate.value, t.foreign)}</span></div></section>`;
    }
    return `<header class="top"><h1>BuddyBudget</h1></header>${head}${budgetBalanceCard()}${budgetBody()}
      <section class="card linkrow" data-act="go-archives"><span>Voyages archivés <span class="hint" style="display:inline">(${archived().length})</span></span></section>`;
  }
  if (nav.screen === "trip") {
    return `<button class="back" data-act="go-budget">‹ Budget courant</button>
      ${t ? `<header class="top"><h1>${tripName(t)}</h1><span class="hint">${tripDates(t)}</span></header>${tripBody(t, true)}` : noTrip()}`;
  }
  if (nav.screen === "archives") return `<button class="back" data-act="go-budget">‹ Budget courant</button><header class="top"><h1>Voyages archivés</h1></header>${archiveList()}`;
  return `<button class="back" data-act="go-archives">‹ Voyages archivés</button>${archiveBody(tripById((nav as { id: string }).id))}`;
}

// ---------- variante C : portefeuille ----------

function shellC() {
  const t = active();
  const sel = nav.screen === "archive" ? "archives" : nav.screen;
  const b = budgetBalance();
  const arch = archived();
  let tripCard = `<div class="pocket new" data-act="create-trip">+ Nouveau voyage</div>`;
  if (t) {
    const s = tripSum(t);
    tripCard = `<div class="pocket trip ${sel === "trip" ? "on" : ""}" data-act="go-trip">
      <div><span class="label">✈ ${tripName(t)}</span><span class="hint">${tripDates(t)}</span></div>
      <div><strong class="${s.balanceLocal < 0 ? "neg-amt" : ""}">${money(s.balanceForeign, t.foreign)}</strong><small>${money(s.balanceLocal)}</small></div></div>`;
  }
  const strip = `<div class="strip">
    <div class="pocket ${sel === "budget" ? "on" : ""}" data-act="go-budget">
      <span class="label">Budget courant</span><div><strong class="${b < 0 ? "neg-amt" : ""}">${money(b)}</strong></div></div>
    ${tripCard}
    <div class="pocket arch ${sel === "archives" ? "on" : ""}" data-act="go-archives">
      <span class="label">Voyages archivés</span><div><strong>${arch.length}</strong><small>${arch[0] ? `Dernier : ${tripName(arch[0])}` : ""}</small></div></div>
  </div>`;
  let body = "";
  if (nav.screen === "budget") body = budgetBody();
  else if (nav.screen === "trip") body = t ? tripBody(t, false) : noTrip();
  else if (nav.screen === "archives") body = archiveList();
  else body = `<button class="back" data-act="go-archives">‹ Voyages archivés</button>${archiveBody(tripById((nav as { id: string }).id))}`;
  return `<header class="top"><h1>BuddyBudget</h1></header>${strip}${body}`;
}

// ---------- dialogues ----------

function openDialog(html: string, onSubmit: (f: FormData) => boolean | void, bind?: (form: HTMLFormElement) => void) {
  dialog.innerHTML = `<form method="dialog" class="stack">${html}</form>`;
  const form = dialog.querySelector("form")!;
  form.querySelector("#cancel")?.addEventListener("click", () => dialog.close());
  bind?.(form);
  form.addEventListener("submit", (e) => {
    if (onSubmit(new FormData(form)) === false) { e.preventDefault(); return; }
    render();
  });
  dialog.showModal();
}

const buttons = (extra = "", ok = "Enregistrer") =>
  `<div class="actions">${extra}<button type="button" id="cancel">Annuler</button><button class="primary" type="submit">${ok}</button></div>`;

function openCreateTrip() {
  const avail = budgetBalance();
  openDialog(`<h2>Nouveau voyage</h2>
    <label>Nom (facultatif)<input name="name" maxlength="40" placeholder="ex. Paris" /></label>
    <div class="row"><label>Départ<input type="date" name="start" value="${TODAY}" required /></label>
      <label>Retour<input type="date" name="end" value="2026-12-20" required /></label></div>
    <label>Devise étrangère<select name="foreign"><option>EUR</option><option>USD</option></select></label>
    <label>Pris dans le Budget courant (CAD)<input type="number" name="withdrawal" inputmode="decimal" step="0.01" min="0" value="0" /></label>
    <span class="hint" id="avail">Disponible : ${money(avail)}</span>
    <label>Apport extérieur (CAD)<input type="number" name="contribution" inputmode="decimal" step="0.01" min="0" value="0" /></label>
    <p><span class="label">Budget initial</span><strong id="total">${money(0)}</strong></p>
    ${buttons("", "Démarrer")}`,
    (f) => {
      const w = parseAmount(f.get("withdrawal")), c = parseAmount(f.get("contribution"));
      const foreign = String(f.get("foreign")) as Currency;
      state.trips.push(trip({ name: String(f.get("name") ?? "").trim(), foreign, start: String(f.get("start")), end: String(f.get("end")),
        r: foreign === "EUR" ? 0.66 : 0.73, withdrawal: w, contribution: c, createdAt: TODAY, entries: [] }));
      nav = { screen: "trip" };
    },
    (form) => {
      const upd = () => {
        const w = parseAmount((form.elements.namedItem("withdrawal") as HTMLInputElement).value) || 0;
        const c = parseAmount((form.elements.namedItem("contribution") as HTMLInputElement).value) || 0;
        form.querySelector("#total")!.textContent = money(w + c);
        const a = form.querySelector("#avail")!;
        a.textContent = w > avail ? `Disponible : ${money(avail)}. Le Budget courant passera à ${money(avail - w)}.` : `Disponible : ${money(avail)}`;
        a.classList.toggle("warn", w > avail);
      };
      form.addEventListener("input", upd);
    });
}

function openFunding(t: PTrip) {
  openDialog(`<h2>Budget initial</h2>
    <label>Pris dans le Budget courant (CAD)<input type="number" name="withdrawal" step="0.01" min="0" value="${t.withdrawal}" /></label>
    <label>Apport extérieur (CAD)<input type="number" name="contribution" step="0.01" min="0" value="${t.contribution}" /></label>
    <p class="hint">Changer la part prise dans le Budget courant met son Transfert à jour.</p>${buttons()}`,
    (f) => {
      t.withdrawal = parseAmount(f.get("withdrawal")) || 0;
      t.contribution = parseAmount(f.get("contribution")) || 0;
      t.initialBudget = t.withdrawal + t.contribution;
    });
}

function openBudgetEntry(kind: BEntry["kind"], existing?: BEntry) {
  const label = kind === "purchase" ? "Achat" : "Recharge";
  openDialog(`<h2>${existing ? `Modifier ${label.toLowerCase()}` : label} · Budget courant</h2>
    <label>Montant (CAD)<input type="number" name="amount" inputmode="decimal" step="0.01" min="0" required value="${existing?.amount ?? ""}" /></label>
    <label>Note (facultatif)<input name="note" value="${esc(existing?.note ?? "")}" /></label>
    <label>Date<input type="date" name="date" value="${existing?.date ?? TODAY}" /></label>
    ${buttons(existing ? `<button type="button" class="danger" id="del">Supprimer</button>` : "")}`,
    (f) => {
      const data = { amount: parseAmount(f.get("amount")), note: String(f.get("note") ?? "").trim(), date: String(f.get("date")) };
      if (!(data.amount > 0)) return false;
      if (existing) Object.assign(existing, data); else state.entries.push({ id: id(), kind, ...data });
    },
    (form) => form.querySelector("#del")?.addEventListener("click", () => {
      state.entries = state.entries.filter((x) => x !== existing); dialog.close(); render();
    }));
}

function openTripEntry(t: PTrip, kind: Entry["kind"], existing?: PEntry) {
  const label = kind === "purchase" ? "Achat" : "Recharge";
  const cur = existing?.currency ?? (kind === "purchase" ? t.foreign : "CAD");
  const src = existing?.source ?? "ext";
  openDialog(`<h2>${existing ? `Modifier ${label.toLowerCase()}` : label} · ${tripName(t)}</h2>
    <div class="row amount-row">
      <label>Montant<input type="number" name="amount" inputmode="decimal" step="0.01" min="0" required value="${existing?.amount ?? ""}" /></label>
      <label>Devise<select name="currency">${[t.foreign, "CAD"].map((c) => `<option ${c === cur ? "selected" : ""}>${c}</option>`).join("")}</select></label>
    </div>
    ${kind === "topup" ? `<div><span class="label">D'où vient l'argent ?</span>
      <label class="choice"><input type="radio" name="source" value="ext" ${src === "ext" ? "checked" : ""}/> Extérieur</label>
      <label class="choice"><input type="radio" name="source" value="budget" ${src === "budget" ? "checked" : ""}/> Budget courant (${money(budgetBalance())})</label></div>` : ""}
    <label>Note (facultatif)<input name="note" value="${esc(existing?.note ?? "")}" /></label>
    <label>Date<input type="date" name="date" value="${existing?.date ?? TODAY}" /></label>
    ${buttons(existing ? `<button type="button" class="danger" id="del">Supprimer</button>` : "")}`,
    (f) => {
      const data = {
        amount: parseAmount(f.get("amount")), currency: String(f.get("currency")) as Currency,
        note: String(f.get("note") ?? "").trim(), date: String(f.get("date")),
        source: kind === "topup" ? (String(f.get("source")) as Source) : undefined,
      };
      if (!(data.amount > 0)) return false;
      if (existing) Object.assign(existing, data); else t.entries.push({ id: id(), kind, rate: t.rate.value, ...data });
    },
    (form) => form.querySelector("#del")?.addEventListener("click", () => {
      t.entries = t.entries.filter((x) => x !== existing); dialog.close(); render();
    }));
}

function openEndTrip(t: PTrip) {
  const bal = tripSum(t).balanceLocal;
  openDialog(`<h2>Terminer ${tripName(t)}</h2>
    <p>Balance du voyage : <strong class="${bal < 0 ? "warn" : ""}">${money(bal)}</strong></p>
    ${bal >= 0
      ? `<p class="hint">Elle revient au Budget courant (${money(budgetBalance())} → ${money(budgetBalance() + bal)}). Le voyage passe aux archives, en lecture seule.</p>`
      : `<div><span class="label">Le voyage finit en déficit</span>
          <label class="choice"><input type="radio" name="deficit" value="report" required /> Reporter le déficit sur le Budget courant (→ ${money(budgetBalance() + bal)})</label>
          <label class="choice"><input type="radio" name="deficit" value="leave" /> Le laisser au voyage archivé</label></div>`}
    ${buttons("", "Terminer")}`,
    (f) => {
      t.archive = { endedAt: TODAY, returned: bal >= 0 || f.get("deficit") === "report" ? bal : null };
      nav = { screen: "budget" };
    });
}

function openTransfer(tid: string) {
  const t = tripById(tid);
  dialog.innerHTML = `<div class="stack"><h2>Transfert · ${tripName(t)}</h2>
    <p class="hint">Un Transfert suit son voyage : il ne se modifie pas ici. Change le prélèvement ou la Recharge dans le voyage, et il se met à jour.</p>
    <div class="actions"><button id="cancel">Fermer</button><button class="primary" id="open">Ouvrir le voyage</button></div></div>`;
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#open")!.addEventListener("click", () => {
    dialog.close();
    nav = t.archive ? { screen: "archive", id: t.id } : { screen: "trip" };
    render();
  });
  dialog.showModal();
}

function openOpening() {
  openDialog(`<h2>Solde de départ</h2>
    <label>Montant (CAD)<input type="number" name="v" step="0.01" value="${state.opening}" /></label>${buttons()}`,
    (f) => { state.opening = parseAmount(f.get("v")) || 0; });
}

// ---------- actions ----------

app.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el) return;
  const t = active();
  const act = el.dataset.act!;
  switch (act) {
    case "go-budget": nav = { screen: "budget" }; break;
    case "go-trip": nav = { screen: "trip" }; break;
    case "go-archives": nav = { screen: "archives" }; break;
    case "go-archive": nav = { screen: "archive", id: el.dataset.id! }; break;
    case "create-trip": return openCreateTrip();
    case "add-b-purchase": return openBudgetEntry("purchase");
    case "add-b-topup": return openBudgetEntry("topup");
    case "edit-b": { const e = state.entries.find((x) => x.id === el.dataset.id); return e && openBudgetEntry(e.kind, e); }
    case "edit-opening": return openOpening();
    case "transfer": return openTransfer(el.dataset.trip!);
    case "add-t-purchase": return t && openTripEntry(t, "purchase");
    case "add-t-topup": return t && openTripEntry(t, "topup");
    case "edit-t": { const e = t?.entries.find((x) => x.id === el.dataset.id); return t && e && openTripEntry(t, e.kind, e); }
    case "funding": return t && openFunding(t);
    case "end-trip": return t && openEndTrip(t);
  }
  render();
  window.scrollTo(0, 0);
});

// ---------- barre de variantes ----------

function cycle(d: number) {
  variant = VARIANTS[(VARIANTS.indexOf(variant) + d + VARIANTS.length) % VARIANTS.length];
  setUrl();
  render();
}

function renderBar() {
  bar.innerHTML = `<button id="prev" aria-label="Variante précédente">◀</button>
    <span>${variant} · ${NAMES[variant]}</span>
    <button id="next" aria-label="Variante suivante">▶</button>
    <select id="sc" aria-label="Scénario">
      ${[["actif", "Voyage actif"], ["deficit", "Voyage en déficit"], ["aucun", "Aucun voyage"]].map(([k, l]) => `<option value="${k}" ${k === scenario ? "selected" : ""}>${l}</option>`).join("")}
    </select>`;
  bar.querySelector("#prev")!.addEventListener("click", () => cycle(-1));
  bar.querySelector("#next")!.addEventListener("click", () => cycle(1));
  bar.querySelector<HTMLSelectElement>("#sc")!.addEventListener("change", (e) => {
    scenario = (e.target as HTMLSelectElement).value;
    state = scenarioState(scenario);
    nav = { screen: "budget" };
    setUrl();
    render();
  });
}

document.addEventListener("keydown", (e) => {
  const tag = (e.target as HTMLElement).tagName;
  if (dialog.open || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement).isContentEditable) return;
  if (e.key === "ArrowLeft") cycle(-1);
  if (e.key === "ArrowRight") cycle(1);
});

function render() {
  document.body.className = `v-${variant}`;
  app.innerHTML = { A: shellA, B: shellB, C: shellC }[variant]();
  app.querySelector(".pocket.on")?.scrollIntoView({ inline: "center", block: "nearest" });
  renderBar();
}

setUrl();
render();
