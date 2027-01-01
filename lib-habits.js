// lib-habits.js: the habits for overview.js and tracker.js: storage, ticking, menus and the habit band.
// Not a widget by itself. Edit HABITS here.
const S = importModule("swiss");

// every habit tracked: the tracker widget and the tick menus show them all
const HABITS = ["Anki", "Cold shower", "Meditate", "Gratitude", "Exercise", "Vyvanse", "Vape", "Coffee", "Sleep aid"];
// habits that also record an amount: ticking one asks how much (the choices, or "Other…" to type it).
// `per`: the number drawn in the habit's box is the amount divided by this (Vyvanse 30 mg shows 3).
// `plural`: the unit takes an s after 1 ("2 times"). `hideOne`: a box shows its number only above 1.
const DOSES = {
  Vyvanse:     { unit: "mg", options: [10, 20, 30, 40, 50, 60, 70], per: 10, times: true },
  Vape:        { unit: "time", plural: true, options: [1, 2, 3], per: 1, hideOne: true },
  Coffee:      { unit: "time", plural: true, options: [1, 2, 3, 4, 5], per: 1, hideOne: true },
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
// the time taken, for a habit with `times`: 5am to 1pm in half hours, saved as "07:30" in data.__times
const TIMES = Array.from({ length: 17 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
function timeText(t) {   // "07:30" → "7:30am", "12:00" → "12pm"
  const [H, M] = t.split(":").map(Number), h12 = H % 12 || 12;
  return `${h12}${M ? ":" + String(M).padStart(2, "0") : ""}${H < 12 ? "am" : "pm"}`;
}
function timeOn(data, h, d) { return ((data.__times || {})[h] || {})[key(d)] || null; }
function lastTime(data, h, d = habitNow()) {
  const m = (data.__times || {})[h] || {}, k = key(d);
  const past = Object.keys(m).filter(x => x < k).sort();
  return past.length ? m[past[past.length - 1]] : null;
}
function setTime(data, h, d, t) {
  data.__times = data.__times || {}; data.__times[h] = data.__times[h] || {};
  if (t === null) delete data.__times[h][key(d)]; else data.__times[h][key(d)] = t;
  save(data);
}
// the likely answers first (now, same as last time), then the iPhone's time wheel for anything else
async function askTime(data, h, d) {
  const now = timeOn(data, h, d), last = lastTime(data, h, d);
  const c = new Date(Date.now()), mins = Math.round((c.getHours() * 60 + c.getMinutes()) / 30) * 30;
  const nowT = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${mins % 60 ? "30" : "00"}`;
  const quick = [];
  if (key(d) === key(habitNow()) && TIMES.includes(nowT)) quick.push([`Now, ${timeText(nowT)}`, nowT]);
  if (last && last !== nowT) quick.push([`Same as last time, ${timeText(last)}`, last]);
  const a = new Alert();
  a.title = `${h}: what time?`;
  if (now) a.message = `Taken at ${timeText(now)}`;
  quick.forEach(([l, t]) => a.addAction((t === now ? "✓ " : "") + l));
  a.addAction("Pick a time…");
  a.addCancelAction("Skip");
  const i = await a.presentSheet();
  if (i < 0) return;
  if (i < quick.length) return setTime(data, h, d, quick[i][1]);
  const at = (t) => { const [H, M] = t.split(":").map(Number); const x = new Date(d); x.setHours(H, M, 0, 0); return x; };
  const p = new DatePicker();
  p.minuteInterval = 30;
  p.minimumDate = at(TIMES[0]); p.maximumDate = at(TIMES[TIMES.length - 1]);
  p.initialDate = at(now || last || (TIMES.includes(nowT) ? nowT : "08:00"));
  let picked;
  try { picked = await p.pickTime(); } catch (e) { return; }   // cancelled
  if (!picked) return;
  const pm = Math.round((picked.getHours() * 60 + picked.getMinutes()) / 30) * 30;
  const t = `${String(Math.floor(pm / 60)).padStart(2, "0")}:${pm % 60 ? "30" : "00"}`;
  setTime(data, h, d, TIMES.includes(t) ? t : t < TIMES[0] ? TIMES[0] : TIMES[TIMES.length - 1]);
}
const doseText = (h, v) => `${v} ${DOSES[h].unit}${DOSES[h].plural && v !== 1 ? "s" : ""}`;
// the number in the habit's box: 30 mg of Vyvanse → "3", 2 coffees → "2"
// (empty for 1 of a `hideOne` habit)
const boxNumber = (h, v) => { const n = Math.round(v / (DOSES[h].per || 1)); return DOSES[h].hideOne && n <= 1 ? "" : String(n); };
// a habit's label in the menus: "✓ Vyvanse 30 mg"
function label(data, h, d, text = h) {
  if (!isDone(data, h, d)) return text;
  const v = hasDose(h) ? doseOn(data, h, d) : null;
  const t = hasDose(h) && DOSES[h].times ? timeOn(data, h, d) : null;
  return `✓ ${text}${v !== null ? " " + doseText(h, v) : ""}${t ? " at " + timeText(t) : ""}`;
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
  if (i < opts.length) { setDose(data, h, d, opts[i]); if (cfg.times) await askTime(data, h, d); return; }
  if (i === opts.length) {
    const t = new Alert();
    t.title = `${h}: dose in ${cfg.unit}`;
    t.addTextField(cfg.unit, now !== null ? String(now) : last !== null ? String(last) : "");
    t.addAction("Save"); t.addCancelAction("Cancel");
    if (await t.present() === -1) return;
    const v = parseFloat(String(t.textFieldValue(0)).replace(",", "."));
    if (v > 0) { setDose(data, h, d, v); if (cfg.times) await askTime(data, h, d); }
    return;
  }
  setDose(data, h, d, null);   // "Not taken"
  if (cfg.times && timeOn(data, h, d)) setTime(data, h, d, null);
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
// One scrolling table: the month and each day's date and weekday along the top, a row of squares per
// habit, names pinned on the left. It opens on today at the right edge; swipe left to go back.
//   [December 2026]                     [January 2027]
//         26 27 28 29 30 31  1  2
//          S  S  M  T  W  T  F  S
//   Anki   ■  □  ■  ■  □  ■  ■  □
// A filled square = done; an amount habit shows its number (Vyvanse 30 mg: 3). View only: nothing on the
// page changes a tick (so nothing gets changed by accident); tick from the widgets.
// If the page's script fails, the error shows at the top.
// `focus`: a habit to scroll into view.
const HISTORY_DAYS_MIN = 30;    // days shown even with few ticks
const HISTORY_DAYS_MAX = 1096;  // and at most three years back, so the page stays light
function historyHTML(data, habits = HABITS, today = key(habitNow()), focus = null) {
  const doses = Object.fromEntries(habits.filter(hasDose).map(h => [h, (data.__doses || {})[h] || {}]));
  const payload = JSON.stringify({ habits, data: Object.fromEntries(habits.map(h => [h, data[h] || []])), today, min: HISTORY_DAYS_MIN, max: HISTORY_DAYS_MAX, focus,
    doses, doseCfg: Object.fromEntries(habits.filter(hasDose).map(h => [h, DOSES[h]])) })
    .replace(/</g, "\\u003c");
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
:root { --bg: #0F1F47; --fg: #FFFFFF; --empty: rgba(255, 255, 255, 0.18); --col: 18px; --name: 94px; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
body { background: var(--bg); color: var(--fg); font: 15px/1.3 "Helvetica Neue", Helvetica, sans-serif;
  padding: calc(env(safe-area-inset-top) + 12px) 0 calc(env(safe-area-inset-bottom) + 16px); }
#err { display: none; margin: 0 16px 12px; padding: 8px; border: 2px solid var(--fg); font-size: 13px; }
.wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; scroll-snap-type: x mandatory; scroll-padding-left: var(--name); }
.r .c, .r .end { scroll-snap-align: start; }
.r { display: flex; width: max-content; }
.name { position: sticky; left: 0; z-index: 2; background: var(--bg); flex: none; width: var(--name); padding-left: 14px;
  font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; display: flex; align-items: center; }
.c { flex: none; width: var(--col); display: flex; align-items: center; justify-content: center; }
.end { flex: none; width: 16px; }
.mon { flex: none; height: 20px; }
.mon span { position: sticky; left: calc(var(--name) + 3px); display: inline-block; background: var(--fg); color: var(--bg);
  font-weight: 600; font-size: 12px; padding: 1px 5px; white-space: nowrap; }
.dn .c { font-size: 10px; font-weight: 700; height: 14px; margin-top: 4px; }
.wd .c { font-size: 10px; height: 14px; margin-bottom: 4px; }
.dn .c.today span { border-bottom: 1px solid var(--fg); }
.h { height: 18px; }
.box { width: 15px; height: 15px; background: var(--empty); color: var(--bg);
  font: 700 10px "Helvetica Neue", Helvetica, sans-serif; display: flex; align-items: center; justify-content: center; }
.box.on { background: var(--fg); }
.note { margin: 12px 14px 0; font-size: 12px; }
</style></head><body style="background:#0F1F47;color:#FFFFFF"><div id="err"></div><div class="wrap" id="wrap"><p class="note" id="loading">Loading…</p></div>
<p class="note">The day turns over at 4am.</p>
<script>
function showError(m) { const e = document.getElementById("err"); e.style.display = "block"; e.textContent = "Error: " + m; }
window.onerror = (m, src, line) => showError(m + " (line " + line + ")");
const P = ${payload};
const sets = Object.fromEntries(P.habits.map(h => [h, new Set(P.data[h])]));
const doses = P.doses;
const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WD = ["S","M","T","W","T","F","S"];
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const amount = (cfg, v) => v + " " + cfg.unit + (cfg.plural && v !== 1 ? "s" : "");
const T = new Date(P.today + "T12:00:00");
// the days: from the first tick of any habit (at least P.min days back) to today, oldest first
const firstKey = P.habits.flatMap(h => P.data[h]).filter(k => k <= P.today).sort()[0];
const days = [];
{ const start = new Date(T); start.setDate(T.getDate() - (P.min - 1));
  const oldest = new Date(T); oldest.setDate(T.getDate() - (P.max - 1));
  let from = firstKey ? new Date(firstKey + "T12:00:00") : start;
  if (isNaN(from) || from > start) from = start;
  if (from < oldest) from = oldest;
  for (let i = 0, d = new Date(from); i < P.max && ymd(d) <= P.today; i++, d.setDate(d.getDate() + 1)) days.push(new Date(d)); }
function number(h, k) {
  const c = P.doseCfg[h], v = c ? (doses[h] || {})[k] : undefined;
  if (v === undefined) return "";
  const n = Math.round(v / (c.per || 1));
  return c.hideOne && n <= 1 ? "" : n;
}
function box(h, d) {
  const k = ymd(d);
  return '<div class="c"><div class="box' + (sets[h].has(k) ? " on" : "") + '">' + number(h, k) + "</div></div>";
}
function render() {
  const runs = [];
  days.forEach((d, i) => { const r = runs[runs.length - 1]; if (r && r.m === d.getMonth() && r.y === d.getFullYear()) r.n++; else runs.push({ m: d.getMonth(), y: d.getFullYear(), n: 1 }); });
  let html = '<div class="r"><div class="name"></div>' + runs.map(r => '<div class="mon" style="width:calc(' + r.n + ' * var(--col))"><span>' + MON[r.m] + " " + r.y + "</span></div>").join("") + '<div class="end"></div></div>';
  html += '<div class="r dn"><div class="name"></div>' + days.map(d => '<div class="c' + (ymd(d) === P.today ? " today" : "") + '"><span>' + d.getDate() + "</span></div>").join("") + '<div class="end"></div></div>';
  html += '<div class="r wd"><div class="name"></div>' + days.map(d => '<div class="c">' + WD[d.getDay()] + "</div>").join("") + '<div class="end"></div></div>';
  html += P.habits.map(h => '<div class="r h" id="h-' + esc(h) + '"><div class="name">' + esc(h) + "</div>" + days.map(d => box(h, d)).join("") + '<div class="end"></div></div>').join("");
  document.getElementById("wrap").innerHTML = html;
}
function redraw() { const w = document.getElementById("wrap"), x = w.scrollLeft, y = scrollY; render(); w.scrollLeft = x; scrollTo(0, y); }
// draw the page first (background and "Loading…"), then build the table, so it is never a blank screen
setTimeout(() => {
  try {
    render();
    // open on today: its column at the right edge (a month label wider than its days can run past it)
    const wrap = document.getElementById("wrap"), last = wrap.querySelector(".dn .today");
    wrap.scrollLeft = last ? last.offsetLeft + last.offsetWidth + 16 - wrap.clientWidth : wrap.scrollWidth;
    if (P.focus) { const el = document.getElementById("h-" + P.focus); if (el) el.scrollIntoView({ block: "center" }); }
  } catch (e) { showError(e && e.message || e); }
}, 50);
</script></body></html>`;
}

// ---- the log: every habit's recent days (the tracker widget), filling the whole widget ----
//   Anki                                    46 days    <- name, days done of those shown
//   ■ ■ □ ■ ■ ■ □ ■ ■ ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■            <- the overview's boxes (12 pt every 15 pt),
//   ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■ □ ■ ■ ■ ■ ■ □ ■ ■               as many to a line as the width takes,
//   …                                                     oldest first, today last
// Every habit that fits with at least one line is shown (the Parameter can choose); then each gets as many
// lines as the height allows, and what's left is shared out between the habits.
// Taps: a habit's name fixes earlier days, its boxes tick today; the rest of the widget opens the history.
const LOG_GAP = 2;      // least space between habits
const SIDE_KEY = 76;   // the name column beside the boxes ("Cold shower" in semibold needs about 70)
// How a habit is set: its name on a line above the boxes (as in an activity log). logPlan can also work out
// the name in a column beside them (`side`), tried and dropped: the name above reads better.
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
  const gap = n < 2 ? 0 : Math.floor((H - n * blockH(lines)) / (n - 1));   // what's left, shared between habits
  return { side, perLine, lines, gap, days: lines * perLine };
}
function drawLog(w, g, data, habits, runURL) {
  const W = g.W, H = g.H - 2;
  // every habit that fits with the name above and one line (the least a habit can take)
  const n = Math.min(habits.length, Math.max(1, Math.floor((H + LOG_GAP) / (2 * S.M + LOG_GAP))));
  const shown = habits.slice(0, n);
  const plan = logPlan(g, n, false);   // the name always on a line above its boxes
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
async function showHistory(data, focus = null) {   // view only: nothing from the page is saved
  const wv = new WebView();
  wv.shouldAllowRequest = req => !/^scriptable-habit:/.test(req.url);
  const html = historyHTML(data, HABITS, key(habitNow()), habitNamed(focus));
  console.log(`history page: ${html.length} characters`);
  await wv.loadHTML(html);
  await wv.present(true);
}

// ---- the Lock Screen (habit-grid.js and tracker.js): the overview's habits, or the Parameter's ----
const LOCK_H = 66;   // usable height of the rectangular Lock Screen slot
const LOCK_GAP = 2;  // space between boxes
function buildLock(family, data, habits) {
  const today = habitNow();
  if (family === "accessoryInline") {
    const done = habits.filter(h => isDone(data, h, today)).length;
    return S.refresh(S.lockInline(`Habits ${done}/${habits.length}`));
  }
  const w = S.lockWidget();
  if (family === "accessoryCircular") {   // today only: a box per habit, stacked
    const size = Math.max(6, Math.min(12, Math.floor(44 / habits.length) - 3));
    w.addSpacer();
    habits.forEach((h, i) => {
      if (i > 0) w.addSpacer(3);
      const row = w.addStack(); row.addSpacer(); S.box(row, size, isDone(data, h, today), true); row.addSpacer();
    });
    w.addSpacer();
    return S.refresh(w);
  }
  // rectangular: a title and rule, then a row of recent days per habit, today last
  const n = habits.length, rowGap = 3;
  const box = Math.max(5, Math.min(12, Math.floor((LOCK_H - 22 - (n - 1) * rowGap) / n)));
  const count = Math.max(1, Math.floor((S.LOCK_W + LOCK_GAP) / (box + LOCK_GAP)));
  const days = lastDays(count);
  S.lockHeader(w, count * (box + LOCK_GAP) - LOCK_GAP, "Habits");
  habits.forEach((h, i) => {
    if (i > 0) w.addSpacer(rowGap);
    const row = w.addStack(); row.centerAlignContent();
    days.forEach((d, j) => { if (j > 0) row.addSpacer(LOCK_GAP); S.box(row, box, isDone(data, h, d), true); });
    row.addSpacer();
  });
  w.addSpacer();
  return S.refresh(w);
}

// ---- the tracker (tracker.js, and habit-grid.js under its old name) ----
// "Tracker": every habit's recent days, filling the widget (drawLog in lib-habits.js): each habit's name and
// how many of the days shown it was done, then the overview's boxes across the whole width, oldest first,
// today last, as many lines as the height allows (large: 4 habits get 80 days each).
// Put habit names in the widget's Parameter (Edit Widget), comma-separated ("Anki, Meditate"), to choose
// which and in what order; empty = every habit in HABITS.
// Taps: a habit's boxes tick today, its name fixes earlier days, the rest of the widget opens the history
// (running the script in the app opens it too: every habit back to its first tick).
// Lock Screen: the overview's habits (or the Parameter's) as rows of recent days, today's boxes, or "Habits 2/4".
function buildTracker(data) {
  const w = S.widget();
  const g = S.grid();
  const named = habitsNamed(args.widgetParameter);
  if (args.widgetParameter && !named.length) {
    S.gRow(w, g.W, [{ text: `No habit called ${args.widgetParameter}` }]);
    return S.finish(w);
  }
  const run = URLScheme.forRunningScript();
  w.url = `${run}?history=1`;   // the widget's edges open the history
  drawLog(w, g, data, named.length ? named : HABITS, run);
  return S.finish(w);
}

async function runTracker() {
  const query = args.queryParameters || {};
  if (!config.runsInWidget && query.history) {
    await showHistory(await load());   // tapped the header
  } else if (!config.runsInWidget && query.habit && HABITS.includes(query.habit)) {
    await tap(await load(), query.habit);   // tapped a habit's boxes: tick today (a dose habit asks how much)
    try { App.close(); } catch (e) {}
  } else if (!config.runsInWidget && query.days && HABITS.includes(query.days)) {
    await habitDays(await load(), query.days);   // tapped a habit's name: fix earlier days
    try { App.close(); } catch (e) {}
  } else if (!config.runsInWidget && !query.preview) {
    await showHistory(await load());   // ran the script in the app
  } else {
    const data = await load();
    const family = config.widgetFamily;
    const named = habitsNamed(args.widgetParameter);
    // the Lock Screen: the Parameter's habits, or the overview's (nine don't fit)
    const widget = family && family.startsWith("accessory") ? buildLock(family, data, named.length ? named : overviewHabits()) : buildTracker(data);
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentLarge();   // ?preview=1: the widget itself, inside the app
  }
  Script.complete();
}

const overviewHabits = () => OVERVIEW_HABITS.filter(h => HABITS.includes(h));

module.exports = { runTracker, buildLock, drawGrid, HABITS, overviewHabits, load, toggle, menu, habitDays, historyHTML, historyRequest, showHistory, drawLog, habitNamed, habitsNamed, tap, doseOn, DOSES };
