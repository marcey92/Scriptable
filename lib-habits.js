// lib-habits.js: the habits for overview.js and tracker.js: storage, ticking, menus and the habit band.
// Not a widget by itself. Edit HABITS here.
const S = importModule("swiss");

// every habit tracked: the tracker widget and the tick menus show them all
const HABITS = ["Anki", "Cold shower", "Meditate", "Gratitude", "Exercise", "Vyvanse", "Vape", "Coffee", "Sleep aid"];
// habits that also record an amount: ticking one asks how much (the choices, or "Other…" to type it).
// `per`: the number drawn in the habit's box is the amount divided by this (Vyvanse 30 mg shows 3).
// `plural`: the unit takes an s after 1 ("2 times"). `hideOne`: a box shows its number only above 1.
const DOSES = {
  Vyvanse:     { unit: "mg", options: [10, 20, 30, 40, 50, 60, 70], per: 10 },
  Vape:        { unit: "time", plural: true, options: [1, 2, 3], per: 1, hideOne: true },
  Coffee:      { unit: "time", plural: true, options: [1, 2, 3, 4, 5], per: 1, hideOne: true },
  "Sleep aid": { unit: "tablet", plural: true, options: [1, 2, 3], per: 1, hideOne: true },
};
// the selection the overview shows (keep it to about four: the overview's calendar and Inbox share its rows)
const OVERVIEW_HABITS = ["Anki", "Cold shower", "Meditate", "Gratitude"];

// ---- storage: a JSON file in Scriptable's folder ----
let fm, cloud = true;
try { fm = FileManager.iCloud(); fm.documentsDirectory(); }
catch (e) { fm = FileManager.local(); cloud = false; }
const path = fm.joinPath(fm.documentsDirectory(), "habit-grid.json");

// renames, applied once to the saved ticks (and amounts), then remembered in data.__renamed
// in order: 2 Jan 2027 the old "Sleep aid" became "X" (a new "Sleep aid" followed), then "X" became "Vape"
const RENAMES = [["Sleep aid", "X"], ["X", "Vape"]];
function migrate(data) {
  const done = data.__renamed = data.__renamed || [];
  let changed = false;
  for (const [from, to] of RENAMES) {
    const tag = `${from}→${to}`;
    if (done.includes(tag)) continue;
    if (data[from]) { data[to] = [...new Set([...(data[to] || []), ...data[from]])]; delete data[from]; }
    const d = data.__doses || {};
    if (d[from]) { d[to] = { ...d[from], ...(d[to] || {}) }; delete d[from]; }
    done.push(tag); changed = true;
  }
  if (changed) save(data);
  return data;
}

async function load() {
  if (!fm.fileExists(path)) return {};
  if (cloud) await fm.downloadFileFromiCloud(path);
  let data;
  try { data = JSON.parse(fm.readString(path)); } catch (e) { return {}; }
  return migrate(data);
}
function save(data) { fm.writeString(path, JSON.stringify(data)); }

// ---- dates ----
function key(d) {
  return `${d.getFullYear()}-${S.p(d.getMonth() + 1)}-${S.p(d.getDate())}`;
}
// the habit day turns over at DAY_STARTS, not midnight: ticking at 1am counts for the evening before
const DAY_STARTS = 4;   // hour
function habitNow() { return new Date(Date.now() - DAY_STARTS * 3600 * 1000); }

function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = habitNow(); d.setDate(d.getDate() - i); out.push(d);
  }
  return out;
}

// ---- ticking ----
// `d` defaults to today; the menu's "Earlier days…" passes a past day
function toggle(data, h, d = habitNow()) {
  const k = key(d), list = data[h] || [];
  data[h] = list.includes(k) ? list.filter(x => x !== k) : [...list, k];
  save(data);
}
function isDone(data, h, d) { return (data[h] || []).includes(key(d)); }

// ---- doses: kept beside the ticks, in data.__doses[habit][day] (a dose always comes with a tick) ----
const hasDose = h => !!DOSES[h];
function doseOn(data, h, d) { const v = ((data.__doses || {})[h] || {})[key(d)]; return v === undefined ? null : v; }
// the last dose recorded before or on `d`, for "same as last time"
function lastDose(data, h, d = habitNow()) {
  const m = (data.__doses || {})[h] || {}, k = key(d);
  const past = Object.keys(m).filter(x => x <= k).sort();
  return past.length ? m[past[past.length - 1]] : null;
}
// set a day's dose (ticking it), or `null` to untick it
function setDose(data, h, d, v) {
  const k = key(d), list = (data[h] || []).filter(x => x !== k);
  data.__doses = data.__doses || {}; data.__doses[h] = data.__doses[h] || {};
  if (v === null) delete data.__doses[h][k];
  else { data.__doses[h][k] = v; list.push(k); }
  data[h] = list;
  save(data);
}
const doseText = (h, v) => `${v} ${DOSES[h].unit}${DOSES[h].plural && v !== 1 ? "s" : ""}`;
// the number in the habit's box: 30 mg of Vyvanse → "3", 2 coffees → "2"
// (empty for 1 of a `hideOne` habit)
const boxNumber = (h, v) => { const n = Math.round(v / (DOSES[h].per || 1)); return DOSES[h].hideOne && n <= 1 ? "" : String(n); };
// a habit's label in the menus: "✓ Vyvanse 30 mg"
function label(data, h, d, text = h) {
  if (!isDone(data, h, d)) return text;
  const v = hasDose(h) ? doseOn(data, h, d) : null;
  return `✓ ${text}${v !== null ? " " + doseText(h, v) : ""}`;
}

// tick or untick a habit on a day; a habit with a dose asks how much
async function tap(data, h, d = habitNow()) {
  if (!hasDose(h)) return toggle(data, h, d);
  const cfg = DOSES[h], now = doseOn(data, h, d), last = lastDose(data, h, d);
  const a = new Alert();
  a.title = `${h}, ${key(d) === key(habitNow()) ? "today" : S.dateLabel(d)}`;
  a.message = now !== null ? `Taken: ${doseText(h, now)}` : "How much?";
  const opts = cfg.options.slice();
  if (last !== null && !opts.includes(last)) opts.unshift(last);
  opts.forEach(v => a.addAction((v === now ? "✓ " : "") + doseText(h, v) + (v === last && now === null ? " (last)" : "")));
  a.addAction("Other…");
  if (now !== null) a.addDestructiveAction("Not taken");
  a.addCancelAction("Cancel");
  const i = await a.presentSheet();
  if (i === -1) return;
  if (i < opts.length) return setDose(data, h, d, opts[i]);
  if (i === opts.length) {
    const t = new Alert();
    t.title = `${h}: dose in ${cfg.unit}`;
    t.addTextField(cfg.unit, now !== null ? String(now) : last !== null ? String(last) : "");
    t.addAction("Save"); t.addCancelAction("Cancel");
    if (await t.present() === -1) return;
    const v = parseFloat(String(t.textFieldValue(0)).replace(",", "."));
    if (v > 0) setDose(data, h, d, v);
    return;
  }
  setDose(data, h, d, null);   // "Not taken"
}

// ---- tick-off menu (tap the header, or run the script in the app) ----
// `extras`: further lines under the habits, [{ label, run }] (the overview adds "Calendars…")
const EARLIER_DAYS = 13;   // how far back "Earlier days…" reaches (the overview's grid shows 13 days)
async function menu(data, extras = []) {
  await dayMenu(data, habitNow(), "Today's habits",
    [{ label: "Earlier days…", run: () => earlierMenu(data) }, ...extras], "Done");
}

// one day's habits: tap a habit to tick or untick it on that day
async function dayMenu(data, d, title, extras = [], cancel = "Back") {
  while (true) {
    const a = new Alert();
    a.title = title;
    for (const h of HABITS) a.addAction(label(data, h, d));
    for (const x of extras) a.addAction(x.label);
    a.addCancelAction(cancel);
    const i = await a.presentSheet();
    if (i === -1) break;
    if (i >= HABITS.length) { await extras[i - HABITS.length].run(); continue; }
    await tap(data, HABITS[i], d);
  }
}

// pick a past day (yesterday first), then tick its habits; for days missed on the widget
async function earlierMenu(data) {
  const days = lastDays(EARLIER_DAYS + 1).slice(0, -1).reverse();
  while (true) {
    const a = new Alert();
    a.title = "Earlier days";
    const labels = days.map((d, i) => i === 0 ? `Yesterday ${S.dayMonth(d)}` : S.dateLabel(d));
    days.forEach((d, i) => {
      const done = HABITS.filter(h => isDone(data, h, d)).length;
      a.addAction(`${labels[i]}  ${done}/${HABITS.length}`);
    });
    a.addCancelAction("Back");
    const i = await a.presentSheet();
    if (i === -1) break;
    await dayMenu(data, days[i], `Habits on ${labels[i]}`);
  }
}

// one habit's last days, today first: tap a day to tick or untick it (tapping a habit's name on a widget)
async function habitDays(data, h) {
  const days = lastDays(EARLIER_DAYS + 1).reverse();
  while (true) {
    const a = new Alert();
    a.title = h;
    a.message = "Tap a day to tick or untick it";
    days.forEach((d, i) => {
      const text = i === 0 ? "Today" : i === 1 ? `Yesterday ${S.dayMonth(d)}` : S.dateLabel(d);
      a.addAction(label(data, h, d, text));
    });
    a.addCancelAction("Done");
    const i = await a.presentSheet();
    if (i === -1) break;
    await tap(data, h, days[i]);
  }
}

// ---- the overview's habit band, on the 15 pt grid ----
// A ruler row (the date as a sign, then each day's initial over its column, today in semibold; tapping it
// redraws the widget), then one row per habit: name | a box per day | count of the days shown.
// Each day is one 15 pt slot: a 12 pt box (or the initial) at its left, then the 3 pt gap.
// On a screen missing from S.WIDGET_W the width falls back to the narrowest, where 13 days don't fit
// (an iPhone Duo's inner screen drew "Invalid canvas size: -22 by 15"): show fewer days, keep the count.
const GRID_DAYS = 13, GRID_BOX = 12, COUNT_MIN = S.M;   // a mini (300 pt) leaves exactly 15 pt: still 13 days
// `habits`: which rows to draw (the overview's selection unless given)
// `dateURL`: what tapping the date row opens (the tracker opens the history); without it the row redraws
function drawGrid(w, W, data, runURL, habits = overviewHabits(), dateURL = null) {
  const nDays = Math.max(1, Math.min(GRID_DAYS, Math.floor((W - S.G.KEY - COUNT_MIN) / S.M)));
  const days = lastDays(nDays);
  const countW = W - S.G.KEY - nDays * S.M;
  const ruler = w.addStack(); ruler.size = new Size(W, S.M); ruler.centerAlignContent(); ruler.spacing = 0;
  // tapping the date row redraws the widget (where tap actions are missing, it opens the habit menu). A tap
  // action only takes on a stack with a background (see swiss.js). The widget's own navy showed as a band
  // (iOS styles the widget background, not a stack's), so the row gets white at 1%: invisible, but there.
  if (dateURL) ruler.url = dateURL;
  else if (S.canAct(ruler)) { ruler.backgroundColor = S.TAP_BG; ruler.setAction("Refresh", { id: "refresh" }); }
  else ruler.url = `${runURL}?menu=1`;
  S.gSign(ruler, S.dateLabel());   // the date as the habit band's sign, like Calendar and Inbox below
  // the initials are drawn into a picture, each centred over its box at exactly 15 pt spacing: laid out
  // as text they either clipped (narrow cells) or drifted (the font's real width differs on the phone)
  const ctx = new DrawContext();
  ctx.size = new Size(nDays * S.M, S.M);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  ctx.setTextAlignedCenter();
  ctx.setTextColor(S.FG);
  days.forEach((d, i) => {
    ctx.setFont(i === days.length - 1 ? S.F.key : S.F.text);
    ctx.drawTextInRect(S.WD[d.getDay()][0], new Rect(i * S.M, 1, GRID_BOX, S.M - 1));
  });
  const img = ruler.addImage(ctx.getImage());
  img.imageSize = new Size(nDays * S.M, S.M);
  S.gCell(ruler, { text: "", w: countW }, S.M);

  for (const h of habits) {
    const row = w.addStack(); row.size = new Size(W, S.M); row.centerAlignContent(); row.spacing = 0;
    // two tap areas side by side, never nested (on the phone a link on the row beat the one on the name):
    // the name lists the habit's days to fix earlier ones; the boxes and count tick today
    S.gCell(row, { text: h, w: S.G.KEY }, S.M).url = `${runURL}?days=${encodeURIComponent(h)}`;
    const ticks = row.addStack(); ticks.size = new Size(W - S.G.KEY, S.M); ticks.centerAlignContent(); ticks.spacing = 0;
    ticks.url = `${runURL}?habit=${encodeURIComponent(h)}`;
    let done = 0;
    for (const d of days) {
      const on = isDone(data, h, d); if (on) done++;
      S.box(ticks, GRID_BOX, on);
      ticks.addSpacer(S.M - GRID_BOX);
    }
    // the count is drawn, right-aligned, like the initials: on a mini its slot is only 15 pt wide,
    // and text in a cell that narrow gets clipped
    const ctx = new DrawContext();
    ctx.size = new Size(countW, S.M); ctx.opaque = false; ctx.respectScreenScale = true;
    ctx.setTextAlignedRight(); ctx.setTextColor(S.FG); ctx.setFont(S.F.mono);
    ctx.drawTextInRect(String(done), new Rect(0, 1, countW, S.M - 1));
    const num = ticks.addImage(ctx.getImage()); num.imageSize = new Size(countW, S.M);
  }
}

// ---- the history: a full-screen page in the app, every habit back to its first tick ----
// Three views, picked at the top (the page remembers the last one):
//   Habits: one section per habit, a row of squares per month, newest first
//   Months: one section per month, a row per habit, so the same day lines up across habits
//   Weeks:  one section per habit, a row per week, Monday to Sunday, so weekdays line up
// A filled square = done. Tap a square to tick or untick that day. The page draws itself from the data and
// tells the script through a link it never opens: scriptable-habit://toggle?h=…&d=YYYY-MM-DD.
// `focus`: a habit to scroll to (a habit widget opens the page there).
const HISTORY_MONTHS_MIN = 3;   // months shown even for a habit with no ticks yet
function historyHTML(data, habits = HABITS, today = key(habitNow()), focus = null) {
  const doses = Object.fromEntries(habits.filter(hasDose).map(h => [h, (data.__doses || {})[h] || {}]));
  const payload = JSON.stringify({ habits, data: Object.fromEntries(habits.map(h => [h, data[h] || []])), today, min: HISTORY_MONTHS_MIN, focus,
    doses, doseCfg: Object.fromEntries(habits.filter(hasDose).map(h => [h, DOSES[h]])) })
    .replace(/</g, "\\u003c");
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
:root { --bg: #0F1F47; --fg: #FFFFFF; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
body { background: var(--bg); color: var(--fg); font: 15px/1.3 "Helvetica Neue", Helvetica, sans-serif;
  padding: calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 32px); }
.tabs { display: flex; gap: 6px; margin-bottom: 8px; }
.tabs button { font: inherit; font-weight: 600; color: var(--fg); background: none; border: 0; padding: 4px 8px; }
.tabs button.on { background: var(--fg); color: var(--bg); }
.sign { display: flex; align-items: center; margin: 28px 0 10px; }
.sign b { background: var(--fg); color: var(--bg); font-weight: 600; padding: 2px 6px; white-space: nowrap; }
.sign i { flex: 1; height: 2px; background: var(--fg); margin-left: 8px; }
.row { display: grid; grid-template-columns: var(--label) 1fr; align-items: center; min-height: 18px; gap: 0 6px; }
.row .m { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.days { display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 2px; }
.weeks .days { grid-template-columns: repeat(7, 22px); gap: 4px; }
.weeks .row { min-height: 0; margin-bottom: 4px; }
.days a { display: block; aspect-ratio: 1; border: 1px solid var(--fg); }
.days a.on { background: var(--fg); }
.days a { color: var(--bg); font-weight: 700; text-align: center; font-size: 0; }
.weeks .days a { font-size: 12px; line-height: 20px; }   /* the amount's number, where the boxes are big enough */
.days a.today { outline: 1px solid var(--fg); outline-offset: 1px; }
.days span { display: block; }
.ruler { font-size: 10px; font-weight: 600; margin-bottom: 2px; min-height: 0; }
.ruler .days span { white-space: nowrap; overflow: visible; }
.weeks .ruler .days span { text-align: center; font-size: 12px; }
.note { margin-top: 28px; font-size: 13px; }
.sheet { position: fixed; left: 0; right: 0; bottom: 0; background: var(--bg); border-top: 2px solid var(--fg);
  padding: 14px 16px calc(env(safe-area-inset-bottom) + 14px); }
.sheet p { font-weight: 600; margin-bottom: 10px; }
.sheet div { display: flex; flex-wrap: wrap; gap: 8px; }
.sheet button { font: inherit; color: var(--fg); background: none; border: 1px solid var(--fg); padding: 8px 12px; }
.sheet button.on { background: var(--fg); color: var(--bg); }
</style></head><body><div class="tabs" id="tabs"></div><div id="page"></div>
<script>
const P = ${payload};
const sets = Object.fromEntries(P.habits.map(h => [h, new Set(P.data[h])]));
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const VIEWS = ["Habits", "Months", "Weeks"];
// the last view, where the page may keep it (a page Scriptable loads from text may not have storage)
const store = (() => { try { localStorage.setItem("t", "1"); return localStorage; } catch (e) { return {}; } })();
let view = VIEWS.includes(store.view) ? store.view : "Habits";
// taps go back to the script through an outbox it collects (see showHistory), not by opening links
const outbox = []; let waiter = null;
function send(url) { outbox.push(url); flush(); }
function flush() { if (waiter && outbox.length) { const w = waiter; waiter = null; w(JSON.stringify(outbox.splice(0))); } }
window.__next = cb => { waiter = cb; flush(); };
if (P.focus) view = "Habits";
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const T = new Date(P.today + "T12:00:00");
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// months from this one back to the first tick in these sets, at least P.min
function months(list) {
  const first = list.flatMap(s => [...s]).filter(k => k <= P.today).sort()[0];
  const start = first ? new Date(first.slice(0, 7) + "-01T12:00:00") : null;
  const out = []; const m = new Date(T.getFullYear(), T.getMonth(), 1, 12);
  for (let i = 0; ; i++) { out.push(new Date(m)); if (i + 1 >= P.min && (!start || m <= start)) break; m.setMonth(m.getMonth() - 1); }
  return out;
}
const monthLabel = m => MON[m.getMonth()] + (m.getFullYear() !== T.getFullYear() ? " " + String(m.getFullYear()).slice(2) : "");
function cell(h, d) {
  const k = ymd(d);
  if (k > P.today) return "<span></span>";
  const v = P.doseCfg[h] ? (P.doses[h] || {})[k] : undefined;
  const c = P.doseCfg[h], r = v !== undefined ? Math.round(v / (c.per || 1)) : "";
  const n = c && c.hideOne && r <= 1 ? "" : r;
  return '<a class="' + (sets[h].has(k) ? "on" : "") + (k === P.today ? " today" : "") + '" data-h="' + esc(h) + '" data-d="' + k + '">' + n + '</a>';
}
function monthCells(h, m) {
  const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); let out = "";
  for (let d = 1; d <= n; d++) out += cell(h, new Date(m.getFullYear(), m.getMonth(), d, 12));
  return out;
}
const sign = (t, id) => '<div class="sign"' + (id ? ' id="' + esc(id) + '"' : "") + '><b>' + esc(t) + '</b><i></i></div>';
const row = (label, cells) => '<div class="row"><span class="m">' + esc(label) + '</span><div class="days">' + cells + '</div></div>';
const dayRuler = '<div class="row ruler"><span></span><div class="days">' + [...Array(31)].map((_, i) => '<span>' + ([1, 8, 15, 22, 29].includes(i + 1) ? i + 1 : "") + '</span>').join("") + '</div></div>';
function habitsView() {
  let html = '<div style="--label: 46px; --n: 31">';
  for (const h of P.habits) { html += sign(h, "h-" + h) + dayRuler; for (const m of months([sets[h]])) html += row(monthLabel(m), monthCells(h, m)); }
  return html + "</div>";
}
function monthsView() {
  let html = '<div style="--label: 84px; --n: 31">';
  for (const m of months(P.habits.map(h => sets[h]))) {
    html += sign(MON[m.getMonth()] + " " + m.getFullYear()) + dayRuler;
    for (const h of P.habits) html += row(h, monthCells(h, m));
  }
  return html + "</div>";
}
function weeksView() {
  let html = '<div class="weeks" style="--label: 46px; --n: 7">';
  const monday = new Date(T); monday.setDate(T.getDate() - (T.getDay() + 6) % 7);
  for (const h of P.habits) {
    const ms = months([sets[h]]), first = ms[ms.length - 1];
    html += sign(h) + '<div class="row ruler"><span></span><div class="days">' + ["M","T","W","T","F","S","S"].map(x => "<span>" + x + "</span>").join("") + "</div></div>";
    for (const w = new Date(monday); new Date(w.getTime() + 6 * 864e5) >= first; w.setDate(w.getDate() - 7)) {
      const days = [...Array(7)].map((_, i) => { const d = new Date(w); d.setDate(w.getDate() + i); return d; });
      html += row(pad(w.getDate()) + "." + pad(w.getMonth() + 1), days.map(d => cell(h, d)).join(""));
    }
  }
  return html + "</div>";
}
function render() {
  document.getElementById("tabs").innerHTML = VIEWS.map(v => '<button class="' + (v === view ? "on" : "") + '" data-view="' + v + '">' + v + "</button>").join("");
  document.getElementById("page").innerHTML = ({ Habits: habitsView, Months: monthsView, Weeks: weeksView })[view]()
    + '<p class="note">Tap a day to tick or untick it. The day turns over at 4am.</p>';
}
const doses = P.doses;
const amount = (cfg, v) => v + " " + cfg.unit + (cfg.plural && v !== 1 ? "s" : "");
let sheet = null;   // the dose picker, for a habit with a dose
function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
function pickDose(h, d) {
  closeSheet();
  const cfg = P.doseCfg[h], now = (doses[h] || {})[d];
  sheet = document.createElement("div"); sheet.className = "sheet";
  const when = new Date(d + "T12:00:00");
  sheet.innerHTML = "<p>" + esc(h) + ", " + when.getDate() + " " + MON[when.getMonth()] + (now !== undefined ? ": " + amount(cfg, now) : "") + "</p><div>"
    + cfg.options.map(v => '<button data-dose="' + v + '" class="' + (v === now ? "on" : "") + '">' + amount(cfg, v) + "</button>").join("")
    + (now !== undefined ? '<button data-dose="0">Not taken</button>' : "") + '<button data-dose="">Cancel</button></div>';
  sheet.dataset.h = h; sheet.dataset.d = d;
  document.body.appendChild(sheet);
}
function setDose(h, d, v) {
  const set = sets[h]; doses[h] = doses[h] || {};
  if (v) { doses[h][d] = v; set.add(d); } else { delete doses[h][d]; set.delete(d); }
  const y = scrollY; render(); scrollTo(0, y);
  send("scriptable-habit://dose?h=" + encodeURIComponent(h) + "&d=" + d + "&v=" + (v || 0));
}
document.addEventListener("click", e => {
  const db = e.target.closest("button[data-dose]");
  if (db) { const h = sheet.dataset.h, d = sheet.dataset.d, v = db.dataset.dose; closeSheet(); if (v !== "") setDose(h, d, +v); return; }
  const b = e.target.closest("button[data-view]");
  if (b) { view = b.dataset.view; try { store.view = view; } catch (e) {} render(); scrollTo(0, 0); return; }
  const a = e.target.closest("a[data-d]"); if (!a) return;
  e.preventDefault();
  const h = a.dataset.h, d = a.dataset.d, set = sets[h];
  if (P.doseCfg[h]) { pickDose(h, d); return; }
  set.has(d) ? set.delete(d) : set.add(d);
  const y = scrollY; render(); scrollTo(0, y);
  send("scriptable-habit://toggle?h=" + encodeURIComponent(h) + "&d=" + d);
});
render();
if (P.focus) { const el = document.getElementById("h-" + P.focus); if (el) el.scrollIntoView(); }
</script></body></html>`;
}

// ---- the log: every habit's recent days (the tracker widget), filling the whole widget ----
// (below: the name above the boxes; with many habits the name and count go beside them instead)
//   Anki                                    46 days    <- name, days done of those shown
//   ■ ■ □ ■ ■ ■ □ ■ ■ ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■            <- the overview's boxes (12 pt every 15 pt),
//   ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■ ■ □ ■ ■               as many to a line as the width takes,
//   …                                                     oldest first, today last
// Every habit that fits with at least one line is shown (the Parameter can choose); then each gets as many
// lines as the height allows. Habits follow each other with no extra space; what's left stays at the bottom.
// Taps: a habit's name fixes earlier days, its boxes tick today; the rest of the widget opens the history.
const LOG_GAP = 0;      // no extra space between habits: the boxes' own 3 pt gap separates them
const SIDE_KEY = 76;   // the name column beside the boxes ("Cold shower" in semibold needs about 70)
// Two ways to set a habit: its name on a line above the boxes (as in an activity log), or its name and
// count in a column beside them (no line of its own). The widget takes whichever shows more days, the name
// above when they tie: large with 4 habits gets 80 days either way, with 9 the side layout gets 30, not 20.
function logPlan(g, n, side) {
  const W = g.W, H = g.H - 2;   // 2 pt short of the slot, as measured on the phone
  const boxesW = side ? W - SIDE_KEY : W;
  const perLine = Math.floor((boxesW + S.M - GRID_BOX) / S.M);   // the last box needs 12 pt, not 15
  const blockH = lines => (side ? 0 : S.M) + lines * S.M;
  const minLines = side ? 2 : 1;   // beside the boxes, the name and count need two lines
  const fits = lines => n * blockH(lines) + (n - 1) * LOG_GAP <= H;
  if (perLine < 1 || !fits(minLines)) return null;
  let lines = minLines;
  while (fits(lines + 1)) lines++;
  return { side, perLine, lines, gap: LOG_GAP, days: lines * perLine };
}
function drawLog(w, g, data, habits, runURL) {
  const W = g.W, H = g.H - 2;
  // every habit that fits with the name above and one line (the least a habit can take)
  const n = Math.min(habits.length, Math.max(1, Math.floor((H + LOG_GAP) / (2 * S.M + LOG_GAP))));
  const shown = habits.slice(0, n);
  const above = logPlan(g, n, false), side = logPlan(g, n, true);
  const plan = side && (!above || side.days > above.days) ? side : above;
  const { perLine, lines, gap } = plan, nDays = plan.days, boxesW = perLine * S.M;
  const t = habitNow(), days = [];
  for (let i = nDays - 1; i >= 0; i--) { const d = new Date(t); d.setDate(t.getDate() - i); days.push(d); }
  shown.forEach((h, j) => {
    const done = days.filter(d => isDone(data, h, d)).length;
    const count = `${done} day${done === 1 ? "" : "s"}`;
    const ctx = new DrawContext();
    ctx.size = new Size(boxesW, lines * S.M); ctx.opaque = false; ctx.respectScreenScale = true;
    ctx.setTextAlignedCenter(); ctx.setTextColor(S.BG);
    days.forEach((d, i) => {
      const x = (i % perLine) * S.M, y = Math.floor(i / perLine) * S.M + (S.M - GRID_BOX) / 2;
      ctx.setFillColor(isDone(data, h, d) ? S.FG : S.EMPTY);
      ctx.fillRect(new Rect(x, y, GRID_BOX, GRID_BOX));
      // an amount habit: the number in its filled box, navy on white
      const v = hasDose(h) ? doseOn(data, h, d) : null;
      const txt = v !== null ? boxNumber(h, v) : "";
      if (txt) {
        ctx.setFont(Font.boldSystemFont(txt.length > 1 ? 7 : 9));
        ctx.drawTextInRect(txt, new Rect(x, y + (txt.length > 1 ? 2 : 0.5), GRID_BOX, GRID_BOX));
      }
    });
    const boxes = (parent, width) => {
      const b = parent.addStack(); b.size = new Size(width, lines * S.M);
      b.url = `${runURL}?habit=${encodeURIComponent(h)}`;
      const img = b.addImage(ctx.getImage()); img.imageSize = new Size(boxesW, lines * S.M);
      b.addSpacer();
    };
    if (plan.side) {
      const row = w.addStack(); row.size = new Size(W, lines * S.M); row.spacing = 0; row.topAlignContent();
      const key = row.addStack(); key.layoutVertically(); key.size = new Size(SIDE_KEY, lines * S.M);
      key.url = `${runURL}?days=${encodeURIComponent(h)}`;
      S.gCell(key, { text: h, w: SIDE_KEY, font: S.F.key }, S.M);
      S.gCell(key, { text: count, w: SIDE_KEY }, S.M);
      key.addSpacer();
      boxes(row, W - SIDE_KEY);
    } else {
      S.gRow(w, W, [{ text: h, font: S.F.key }, { text: count, w: Math.ceil(count.length * 6.4) + 12, right: true }])
        .url = `${runURL}?days=${encodeURIComponent(h)}`;
      boxes(w, W);
    }
    if (j < n - 1) w.addSpacer(gap);
  });
}

// a habit named in a widget's Parameter field (any case), or null
const habitNamed = t => HABITS.find(h => h.toLowerCase() === String(t || "").trim().toLowerCase()) || null;
// the Parameter as a list of habits ("Anki, Meditate"), in the order given; names that match nothing are left out
const habitsNamed = t => String(t || "").split(",").map(habitNamed).filter((h, i, a) => h && a.indexOf(h) === i);

// the toggle link from the page → tick or untick that day; anything else loads as normal
function historyRequest(data, url) {
  const dm = /^scriptable-habit:\/\/dose\?h=([^&]*)&d=(\d{4})-(\d\d)-(\d\d)&v=([\d.]+)$/.exec(url || "");
  if (dm) {
    const h = decodeURIComponent(dm[1]), v = parseFloat(dm[5]);
    if (hasDose(h)) setDose(data, h, new Date(+dm[2], +dm[3] - 1, +dm[4], 12), v > 0 ? v : null);
    return false;
  }
  const m = /^scriptable-habit:\/\/toggle\?h=([^&]*)&d=(\d{4})-(\d\d)-(\d\d)$/.exec(url || "");
  if (!m) return true;
  const h = decodeURIComponent(m[1]);
  if (HABITS.includes(h)) toggle(data, h, new Date(+m[2], +m[3] - 1, +m[4], 12));
  return false;
}

// the page shows while the script waits for its taps: each wait asks the page for what it has sent
// (evaluateJavaScript with a callback: the page calls completion() when there is something), until the
// page is closed
async function showHistory(data, focus = null) {
  const wv = new WebView();
  wv.shouldAllowRequest = req => historyRequest(data, req.url);
  await wv.loadHTML(historyHTML(data, HABITS, key(habitNow()), habitNamed(focus)));
  const closed = wv.present(true).then(() => null);
  while (true) {
    const got = await Promise.race([wv.evaluateJavaScript("__next(completion)", true).catch(() => null), closed]);
    if (got === null || got === undefined) break;
    for (const url of JSON.parse(got)) historyRequest(data, url);
  }
}

const overviewHabits = () => OVERVIEW_HABITS.filter(h => HABITS.includes(h));

module.exports = { drawGrid, HABITS, overviewHabits, load, toggle, menu, habitDays, historyHTML, historyRequest, showHistory, drawLog, habitNamed, habitsNamed, tap, doseOn, DOSES };
