const S = importModule("swiss");
const H = importModule("lib-habits");

// "Tracker": every habit in HABITS (lib-habits.js), set like the overview's habit band:
//   [Thu 31.12]  F S S M T W T F S S M T W     <- the date as a sign, then each day's initial
//   Anki         ■ □ ■ ■ □ ...               9 <- one row per habit, up to 13 days, count
// The overview shows only its selection (OVERVIEW_HABITS); this widget shows them all: medium fits 7,
// large 20. Taps work as on the overview: the boxes tick today, the name fixes earlier days, the date
// redraws the widget (or, without tap actions, opens the tick menu).
function build(data) {
  const w = S.widget();
  const g = S.grid();
  if (g.small) {
    S.gRow(w, g.W, [{ text: "Tracker: use medium or large" }]);
    return S.finish(w);
  }
  const habits = H.HABITS.slice(0, g.rows - 1);   // one row for the date
  H.drawGrid(w, g.W, data, URLScheme.forRunningScript(), habits);
  return S.finish(w);
}

// ---- run ----
const query = args.queryParameters || {};
if (!config.runsInWidget && query.habit && H.HABITS.includes(query.habit)) {
  H.toggle(await H.load(), query.habit);   // tapped a habit's boxes: tick today
  try { App.close(); } catch (e) {}
} else if (!config.runsInWidget && query.days && H.HABITS.includes(query.days)) {
  await H.habitDays(await H.load(), query.days);   // tapped a habit's name: fix earlier days
  try { App.close(); } catch (e) {}
} else if (!config.runsInWidget && query.menu) {
  await H.menu(await H.load());   // tapped the date where tap actions are missing
} else {
  const data = await H.load();
  const family = config.widgetFamily;
  const widget = family && family.startsWith("accessory") ? S.lockInline("Tracker: use a Home Screen size") : build(data);
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentLarge();   // preview when run inside the app
}
Script.complete();
