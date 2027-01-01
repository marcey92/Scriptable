// lib-reminders.js: today's reminders, their rows and Lock Screen lines (reminders.js and today.js load it). Not a widget by itself.
const S = importModule("swiss");

// "Reminders": what's left to do today from Apple Reminders, set like the overview's timetable.
// A reminder with a date only shows up on its day (and stays, as LATE, until it's done):
//   [Reminders]  ━━━━━━━━━━━━━━━━━━━━  1 overdue
//   LATE   24.11  Renew passport     Hom    <- overdue: LATE, then its date (or time, if due earlier today)
//   FRI    —      Buy batteries      Sho    <- today: the weekday, "—" when it has no time
//          14:00  Call landlord      Hom
//                 Fix bike light     Hom    <- no due date (newest first, after the dated ones)
// The list's first three letters are on the right, like a platform number, when the reminders shown come
// from more than one list.
// The widget's Parameter field can name lists to show, e.g. "Shopping, Home"; empty = every list.
const TITLE = "Reminders";
const REMINDERS_URL = "x-apple-reminderkit://";
const LIST_W = 36;      // the list column at the right edge, left-aligned so every code starts at the same place: its first three letters
const UNDATED = true;   // also show reminders without a due date, after the dated ones

const lists = () => (args.widgetParameter || "").split(",").map(x => x.trim()).filter(Boolean);

// ---- loading ----
// returns { items: [{ id, title, list, due, timed, overdue, today }] } or { error }
// `opts.all`: every incomplete reminder, later dates included; `opts.hidden`: list titles to leave out
async function load(names = lists(), opts = {}) {
  try {
    let cals = [], order = [];
    const hidden = new Set((opts.hidden || []).map(t => t.toLowerCase()));
    if (names.length || hidden.size || opts.all) {
      const all = await Calendar.forReminders();
      order = all.map(c => c.title);
      if (!names.length && hidden.size) { cals = all.filter(c => !hidden.has(c.title.toLowerCase())); if (!cals.length) return { error: "Every list is hidden: run the script to choose" }; }
    }
    if (names.length) {
      const all = await Calendar.forReminders();
      const wanted = names.map(n => n.toLowerCase());
      cals = all.filter(c => wanted.includes(c.title.toLowerCase()));
      if (!cals.length) return { error: `No list named ${names.join(", ")}` };
    }
    const rs = await Reminder.allIncomplete(cals);
    const now = new Date(), end = S.dayStart(1);
    const items = rs.map(r => {
      const due = r.dueDate || null, timed = !!(due && r.dueDateIncludesTime);
      // a reminder due today without a time isn't overdue until the day is over
      const overdue = !!due && (timed ? due < now : due < S.dayStart(0));
      return { id: r.identifier, title: r.title || "", list: (r.calendar && r.calendar.title) || "", due, timed, overdue, today: !!due && due < end && !overdue,
               created: r.creationDate ? r.creationDate.getTime() : 0 };
    }).filter(it => opts.all || (it.due ? it.overdue || it.today : UNDATED));   // unless all: nothing from days still to come
    items.sort((a, b) => (!a.due - !b.due) || (a.due && b.due ? a.due - b.due : b.created - a.created));
    if (names.length) order = names;
    return { items, order };
  } catch (e) { return { error: "Open Scriptable to allow Reminders access" }; }
}

// the time column: its date when overdue or later, the time today, "—" today without a time
function whenText(it) {
  if (!it.due) return "";
  if (it.today) return it.timed ? S.timeLabel(it.due) : "—";
  if (it.overdue && it.timed && it.due >= S.dayStart(0)) return S.timeLabel(it.due);   // earlier today
  return S.dayMonth(it.due);
}

function headRight(data) {
  if (data.error) return null;
  const late = data.items.filter(it => it.overdue).length;
  const today = data.items.filter(it => it.today).length;
  return late ? `${late} overdue` : today ? `${today} today` : null;
}

// ---- Home Screen widget ----
// the day column: LATE for overdue, the weekday within a week, the date beyond; blank without a date
function dayText(it) {
  if (!it.due) return "";
  if (it.overdue) return "LATE";
  const d = new Date(it.due); d.setHours(0, 0, 0, 0);
  const days = Math.round((d - S.dayStart(0)) / 86400000);
  return days < 7 ? S.WD[it.due.getDay()].slice(0, 3).toUpperCase() : S.dayMonth(it.due);
}
// the time column: the date when overdue from an earlier day, else the time, "—" without one
function timeText(it) {
  if (!it.due) return "";
  if (it.overdue && it.due < S.dayStart(0)) return S.dayMonth(it.due);
  return it.timed ? S.timeLabel(it.due) : "—";
}

// up to `n` rows into a stack W wide
function drawRows(w, W, data, n, small = false) {
  const note = text => S.gRow(w, W, small ? [{ text }] : [{ text: "", w: S.G.KEY }, { text }]);
  if (data.error) { note(data.error); return; }
  if (!data.items.length) { note("Nothing to do"); return; }
  const shown = data.items.slice(0, n);
  const withList = !small && new Set(shown.map(it => it.list)).size > 1;
  let prev = null;
  for (const it of shown) {
    const day = dayText(it);
    const what = { text: it.title };
    const cells = small ? [{ text: whenText(it), w: S.G.T, font: S.F.mono }, what]
      : [{ text: day === prev ? "" : day, w: S.G.D, font: S.F.key }, { text: timeText(it), w: S.G.T, font: S.F.mono }, what,
         ...(withList ? [{ text: it.list.slice(0, 3), w: LIST_W }] : [])];
    S.gRow(w, W, cells);
    prev = day;
  }
}

// kept together by list (the Today widget): each list's reminders in the usual order (overdue, today,
// later dates, then undated newest first), the lists in the Reminders app's order (or the Parameter's).
// Each row ends with its list's first three letters, as on the Reminders widget, when more than one list shows.
function drawGrouped(w, W, data, n, small = false) {
  if (data.error || !data.items.length) return drawRows(w, W, data, n, small);
  const rank = t => { const i = (data.order || []).findIndex(o => o.toLowerCase() === t.toLowerCase()); return i < 0 ? 999 : i; };
  const lists = [...new Set(data.items.map(it => it.list))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  drawRows(w, W, { items: lists.flatMap(l => data.items.filter(it => it.list === l)) }, n, small);
}

// ---- which lists the Today widget shows (its own choice, made by running it in the app) ----
const hiddenFm = FileManager.local();
const hiddenPath = hiddenFm.joinPath(hiddenFm.documentsDirectory(), "swiss-today-hidden-lists.json");
function hiddenLists() {
  try { return hiddenFm.fileExists(hiddenPath) ? JSON.parse(hiddenFm.readString(hiddenPath)) : []; } catch (e) { return []; }
}
// a menu of every Reminders list, ✓ for shown; tap to hide or show, Done to finish
async function chooseLists() {
  let all = [];
  try { all = await Calendar.forReminders(); } catch (e) { return; }
  const hidden = new Set(hiddenLists());
  while (true) {
    const a = new Alert();
    a.title = "Reminders lists in the Today widget";
    for (const c of all) a.addAction((hidden.has(c.title) ? "   " : "✓ ") + c.title);
    a.addCancelAction("Done");
    const i = await a.presentSheet();
    if (i === -1) break;
    const t = all[i].title;
    if (hidden.has(t)) hidden.delete(t); else hidden.add(t);
    try { hiddenFm.writeString(hiddenPath, JSON.stringify([...hidden])); } catch (e) {}
  }
}

// ---- Lock Screen ----
function lockLines(data, max) {
  if (data.error) return [data.error];
  const out = data.items.filter(it => it.due).slice(0, max).map(it => `${whenText(it)} ${it.title}`);
  return out.length ? out : ["Nothing due"];
}
function buildLockRect(data) {
  const w = S.lockWidget();
  lockLines(data, 3).forEach((text, i) => { if (i > 0) w.addSpacer(3); S.lockText(w, text); });
  w.addSpacer();
  return w;
}
const dueCount = data => data.error ? 0 : data.items.filter(it => it.overdue || it.today).length;

module.exports = { TITLE, REMINDERS_URL, load, drawGrouped, hiddenLists, chooseLists, headRight, drawRows, lockLines, buildLockRect, dueCount };
