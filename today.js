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
// Reminders: every one not yet done, later dates included, kept together by list (its code on the right). Large:
// the weather keeps its WX_LARGE rows and the reminders get the rest; medium and small: the reminders take
// what they need (up to REM_MAX rows), the weather the rest (at least WX_MIN).
// Tapping the weather opens Weather, tapping the reminders opens Reminders. Run the script in the app to
// choose which lists show; the Parameter field can instead name lists ("Shopping, Home"), in that order.
const REM_MAX = 4;
const WX_MIN = 2;
const WX_LARGE = 8;   // the weather's rows on the large widget (its next 24 hours, 3-hourly)

function build(wx, rem) {
  const w = S.widget();
  const g = S.grid();
  const content = g.rows - 2;   // one row for each sign
  const wanted = rem.error || !rem.items.length ? 1 : rem.items.length;
  const remN = g.large ? Math.max(2, content - WX_LARGE) : Math.max(1, Math.min(REM_MAX, wanted, content - WX_MIN));
  const wxN = content - remN;

  // each section is its own tap area, side by side in the stack, never one inside the other (as the overview)
  const wxBox = w.addStack(); wxBox.layoutVertically(); wxBox.url = Wx.TAP_URL;
  S.gSection(wxBox, g.W, Wx.TITLE, g.small ? null : Wx.status(wx));
  Wx.drawRows(wxBox, g.W, wx, wxN, g.small);

  const remBox = w.addStack(); remBox.layoutVertically(); remBox.url = R.REMINDERS_URL;
  S.gSection(remBox, g.W, R.TITLE, g.small ? null : R.headRight(rem));
  R.drawGrouped(remBox, g.W, rem, remN, g.small);

  return S.finish(w);
}

// ---- run ----
if (!config.runsInWidget && !(args.queryParameters || {}).preview) await R.chooseLists();   // run in the app: choose the lists first
const [wx, rem] = await Promise.all([Wx.loadWeather(), R.load(undefined, { all: true, hidden: R.hiddenLists() })]);   // the first run in the app asks for location and Reminders access
const family = config.widgetFamily;
const widget = family && family.startsWith("accessory") ? S.lockInline("Today: use a Home Screen size") : build(wx, rem);
S.refresh(widget);
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();   // then a preview inside the app
Script.complete();
