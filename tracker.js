const S = importModule("swiss");
const H = importModule("lib-habits");

// "Tracker": every habit's recent days (drawLog in lib-habits.js): the overview's boxes, two weeks to a
// line, oldest first, today last, with the habit's name and how many of those days it was done.
// Large fits up to 9 habits (as many lines each as fit, up to 12 weeks), medium 4, small 2.
// Put habit names in the widget's Parameter (Edit Widget), comma-separated ("Anki, Meditate"), to choose
// which and in what order; empty = every habit in HABITS.
// Taps: a habit's boxes tick today, its name fixes earlier days, the rest of the widget opens the history (running
// the script in the app opens it too: every habit back to its first tick, in three views).
function build(data) {
  const w = S.widget();
  const g = S.grid();
  const named = H.habitsNamed(args.widgetParameter);
  if (args.widgetParameter && !named.length) {
    S.gRow(w, g.W, [{ text: `No habit called ${args.widgetParameter}` }]);
    return S.finish(w);
  }
  const run = URLScheme.forRunningScript();
  w.url = `${run}?history=1`;   // the widget's edges open the history
  H.drawLog(w, g, data, named.length ? named : H.HABITS, run);
  return g.large ? S.refresh(w) : S.finish(w);   // large: drawLog already pushed "Today" to the bottom
}

// ---- run ----
const query = args.queryParameters || {};
if (!config.runsInWidget && query.history) {
  await H.showHistory(await H.load());   // tapped the header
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
