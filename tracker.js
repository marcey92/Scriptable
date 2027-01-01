const S = importModule("swiss");
const H = importModule("lib-habits");

// "Tracker": every habit in HABITS (lib-habits.js), set like the overview's habit band:
//   [Thu 31.12]  F S S M T W T F S S M T W     <- the date as a sign, then each day's initial
//   Anki         ■ □ ■ ■ □ ...               9 <- one row per habit, up to 13 days, count
// The overview shows only its selection (OVERVIEW_HABITS); this widget shows them all: medium fits 7,
// large 20. Taps work as on the overview: the boxes tick today, the name fixes earlier days, the date
// opens the history: every habit month by month, back to its first tick (also what running it in the app shows).
// With a habit's name in the widget's Parameter field (Edit Widget), it shows just that habit's squares:
// a row per month on medium and large, a row per week on small. Tapping it opens the history at that habit.
function build(data) {
  const w = S.widget();
  const g = S.grid();
  const one = args.widgetParameter ? H.habitNamed(args.widgetParameter) : null;
  if (args.widgetParameter && !one) {
    S.gRow(w, g.W, [{ text: `No habit called ${args.widgetParameter}` }]);
    return S.finish(w);
  }
  if (one) {
    H.drawHabitWidget(w, g.W, g.rows, data, one, g.small);
    w.url = `${URLScheme.forRunningScript()}?history=1&habit=${encodeURIComponent(one)}`;
    return S.finish(w);
  }
  if (g.small) {
    S.gRow(w, g.W, [{ text: "Tracker: use medium or large" }]);
    return S.finish(w);
  }
  const habits = H.HABITS.slice(0, g.rows - 1);   // one row for the date
  const run = URLScheme.forRunningScript();
  H.drawGrid(w, g.W, data, run, habits, `${run}?history=1`);
  return S.finish(w);
}

// ---- run ----
const query = args.queryParameters || {};
if (!config.runsInWidget && query.history) {
  await H.showHistory(await H.load(), query.habit);   // tapped the date, or a one-habit widget
} else if (!config.runsInWidget && query.habit && H.HABITS.includes(query.habit)) {
  H.toggle(await H.load(), query.habit);   // tapped a habit's boxes: tick today
  try { App.close(); } catch (e) {}
} else if (!config.runsInWidget && query.days && H.HABITS.includes(query.days)) {
  await H.habitDays(await H.load(), query.days);   // tapped a habit's name: fix earlier days
  try { App.close(); } catch (e) {}
} else if (!config.runsInWidget && !query.preview) {
  await H.showHistory(await H.load());   // ran the script in the app
} else {
  const data = await H.load();
  const family = config.widgetFamily;
  const widget = family && family.startsWith("accessory") ? S.lockInline("Tracker: use a Home Screen size") : build(data);
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentLarge();   // ?preview=1: the widget itself, inside the app
}
Script.complete();
