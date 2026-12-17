const S = importModule("swiss");
const Wx = importModule("lib-weather");
const R = importModule("lib-reminders");

// "Today": weather and reminders in one widget (made for the medium size), set like the overview:
//   [Weather]    ━━━━━━━━━━━━━━━━━━━━━━━━  London
//   Now    3°    Cloudy             8 mph    0%
//   03:00  2°    Cloudy             7 mph    0%
//   06:00  2°    Drizzle            8 mph   27%
//   [Reminders]  ━━━━━━━━━━━━━━━━━━━  1 overdue
//   LATE   24.11  Renew passport           Hom
//   FRI    —      Buy batteries            Sho
// The reminders take what they need (up to REM_MAX rows), the weather the rest (at least WX_MIN).
// Tapping the weather opens Weather, tapping the reminders opens Reminders. The Parameter field names
// reminder lists to show, as on the Reminders widget.
const REM_MAX = 4;
const WX_MIN = 2;

function build(wx, rem) {
  const w = S.widget();
  const g = S.grid();
  const content = g.rows - 2;   // one row for each sign
  const wanted = rem.error || !rem.items.length ? 1 : rem.items.length;
  const remN = Math.max(1, Math.min(REM_MAX, wanted, content - WX_MIN));
  const wxN = content - remN;

  // each section is its own tap area, side by side in the stack, never one inside the other (as the overview)
  const wxBox = w.addStack(); wxBox.layoutVertically(); wxBox.url = Wx.TAP_URL;
  S.gSection(wxBox, g.W, Wx.TITLE, g.small ? null : Wx.status(wx));
  Wx.drawRows(wxBox, g.W, wx, wxN, g.small);

  const remBox = w.addStack(); remBox.layoutVertically(); remBox.url = R.REMINDERS_URL;
  S.gSection(remBox, g.W, R.TITLE, g.small ? null : R.headRight(rem));
  R.drawRows(remBox, g.W, rem, remN, g.small);

  return S.finish(w);
}

// ---- run ----
const [wx, rem] = await Promise.all([Wx.loadWeather(), R.load()]);   // the first run in the app asks for location and Reminders access
const family = config.widgetFamily;
const widget = family && family.startsWith("accessory") ? S.lockInline("Today: use a Home Screen size") : build(wx, rem);
S.refresh(widget);
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();   // preview when run inside the app
Script.complete();
