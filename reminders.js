const S = importModule("swiss");
const R = importModule("lib-reminders");

// "Reminders": what's left to do today, under a station sign. Tapping the widget opens Reminders.
// The widget's Parameter field can name lists to show, e.g. "Shopping, Home"; empty = every list.
// The loading and rows live in lib-reminders.js.
function buildWidget(data) {
  const { w, g, rows } = S.board(R.TITLE, R.headRight(data));
  R.drawRows(w, g.W, data, rows, g.small);
  return S.finish(w);
}

// ---- run ----
const data = await R.load();   // the first run in the app asks for Reminders access
const family = config.widgetFamily;
const widget = family === "accessoryRectangular" ? R.buildLockRect(data)
  : family === "accessoryCircular" ? S.lockCircle(String(R.dueCount(data)))
  : family === "accessoryInline" ? S.lockInline(R.lockLines(data, 1)[0])
  : buildWidget(data);
widget.url = R.REMINDERS_URL;   // tapping anywhere opens Reminders
S.refresh(widget);
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();   // preview when run inside the app
Script.complete();
