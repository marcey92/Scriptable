const S = importModule("swiss");
const Wx = importModule("lib-weather");

// "Weather": the next hours as a timetable under a station sign. The forecast and rows live in lib-weather.js.
function buildWidget(data) {
  const { w, g, rows } = S.board(Wx.TITLE, Wx.status(data));
  Wx.drawRows(w, g.W, data, rows, g.small);
  return S.finish(w);
}

// ---- run ----
const data = await Wx.loadWeather();   // first run in the app triggers the location permission prompt
const family = config.widgetFamily;
const widget = family === "accessoryRectangular" ? Wx.buildLockRect(data)
  : family === "accessoryCircular" ? S.lockCircle(Wx.nowTemp(data))
  : family === "accessoryInline" ? S.lockInline(Wx.nowLine(data))
  : buildWidget(data);
S.refresh(widget);
if (Wx.TAP_URL) widget.url = Wx.TAP_URL;

if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();   // preview when run inside the app
Script.complete();
