# Swiss widgets

Scriptable widgets for iOS in one fixed style, like a station departure board: each section opens with its name as a sign (navy on a white block) and a thick rule, then rows on a 15 pt grid. White on deep navy, square boxes, no colour.

| Script | What it shows | Sizes |
| --- | --- | --- |
| `weather.js` | Hours, temperature, conditions, wind (with gusts when strong), rain chance; UV next to the place from 3 up | Small, medium, large, Lock Screen |
| `hermes.js` | What Hermes did on its own, one line each; header shows when it last ran. A failed calendar add on the phone shows as a ★ line | Small, medium, large |
| `quotes.js` | A mock-motivational work quote, new each day; each weekday has its own | Lock Screen, small, medium |
| `reminders.js` | What's left in Apple Reminders today: overdue, today, then undated, with each one's list. Tap to open Reminders | Small, medium, large, Lock Screen |
| `today.js` | Weather and reminders in one widget: a Weather sign with the next hours, then a Reminders sign with every reminder not yet done (later dates too), kept together by list with each list's first three letters on the right. Large: the weather keeps its 8 rows and the reminders get the rest; medium: up to 4 reminders. Run it in the app to choose which lists show. Tap the weather for Weather, the reminders for Reminders | Medium (small, large) |
| `overview.js` | Habits, calendar and Inbox set like a timetable on a 15 pt grid: a day ruler over 13 days of habits, then day / time / what for as many events as fit (up to a month ahead) and the Inbox (at most 5). Tap a habit's boxes to tick today, its name to fix earlier days, the date to refresh, the Calendar sign to choose calendars | Large |
| `tracker.js` | Every habit's recent days, filling the widget: the overview's boxes, oldest first, today last, as many lines as fit. Each habit's name and count ("16 days") go on a line above its boxes, with what's left of the height shared between habits: with 9 habits, large shows 20 days each, extra-large 40; with 4 habits, large shows 80. Put names in the Parameter ("Anki, Meditate") to choose which. Tap a habit's boxes to tick today, its name to fix earlier days, anywhere else for the history. Run it in the app for the history, back to each habit's first tick, as one table: the month and dates along the top, a row of squares per habit, opening on today; swipe left to go back (up to three years). View only: nothing there changes a tick. On the Lock Screen it shows the overview's four habits (or the Parameter's): rectangular, a row of recent days each; circular, today's boxes; inline, "Habits 2/4" | Large (medium, small), Lock Screen |
| `habit-grid.js` | The tracker under its old name, so widgets set up with it (the Lock Screen one) keep updating | Lock Screen, any |
| `swiss.js` | The shared style. Not a widget; the others load it | |
| `lib-calendar.js`, `lib-habits.js`, `lib-now.js`, `lib-weather.js`, `lib-reminders.js` | The calendar, habit, Inbox, weather and reminders logic, shared by the widgets that show them. Not widgets | |
| `update.js` | Pulls the latest scripts from this repo | Run in the app |

Every Home Screen widget also fills the iPhone's **extra-large** size (iOS 27, 4 × 6 icons): `S.grid` counts any family starting `extraLarge` as large and two icon rows taller (550 pt on a 393 × 852 screen). The tracker then shows 140 days per habit. The exact family name Scriptable reports isn't confirmed yet.

## The style lives in one file

Every widget starts with `importModule("swiss")`. Colours, type, margins, the grid, the sign and the box all come from `swiss.js`, so a change there reaches every widget. A new widget should build itself from `S.board` (a widget opened by its sign), `S.gRow`, `S.box` and `S.finish` and add no colours or sizes of its own.

## Install

1. Copy all the `.js` files into Scriptable (they live in iCloud Drive → Scriptable).
2. Run each widget once inside the app so iOS can ask for calendar or location access.
3. Add a Scriptable widget to the Home Screen or Lock Screen and pick the script.
4. Scriptable 1.8 has no "When Interacting" setting: taps on a widget either follow a link the script sets (opening Scriptable, Calendar or Mail) or, for the overview's date row, redraw the widget in place.

The habit list is `HABITS` at the top of `lib-habits.js`: the tracker widget and the tick menus show all of them. The overview shows only the ones in `OVERVIEW_HABITS` (just below it), so adding habits doesn't push its calendar and Inbox down. Add a habit to `HABITS` to track it; add it to `OVERVIEW_HABITS` too if it should be on the overview.

A habit in `DOSES` (just below `HABITS`) also records an amount: Vyvanse in mg (10 to 70), Vape in times, Coffee in times (Sleep aid is just done or not). Ticking it, from the widgets, the menus or the history, asks how much: the usual amounts, the last one first, or **Other…** to type one. Tapping it again changes the amount or marks it **Not taken**. Its filled boxes show a number: Vyvanse the dose in tens (30 mg shows 3), Vape and Coffee how many, but only above one (one is a plain filled box). The menus show it after the name ("✓ Coffee 2 times"), the history's Weeks view in its boxes. Vyvanse then asks the time taken: **Now** (rounded to the half hour, between 5am and 1pm), **Same as last time**, or **Pick a time…** for the iPhone's time wheel (half hours, 5am to 1pm); **Skip** leaves it blank; the menus show it after the dose ("✓ Vyvanse 30 mg at 7:30am"). Amounts and times are saved in `habit-grid.json` with the ticks. To rename a habit without losing its days, add the old and new names to `RENAMES` in `lib-habits.js`: the saved ticks move once, the next time a script loads them.

Missed a day? Tap the habit's **name** on the overview. A list opens with that habit's last two weeks (Today, Yesterday, Wed 21.10, …), ✓ on the ticked ones; tap a day to tick or untick it, then Done. Tapping the boxes still ticks today. Habits turn over to a new day at 4am, so a tick at 1am counts for the evening before.

Ticking in place (without Scriptable opening) isn't possible yet: Scriptable 1.8's buttons and toggles never tell the script what was tapped (`args.widgetAction` is always null), so the only tap that works inside the widget is a refresh.

After that, run `update.js` to pull changes from GitHub. For a private repo, put a read-only token in `TOKEN` at the top of `update.js` on your phone (never commit it).

## The Inbox

The overview's Inbox reads `https://misc.mrdrr.uk/widget/api/now`, one list that Hermes keeps up to date and fully decides: which items, their order, the stars and the wording (format: `apps/widget/README.md` in misc-apps). Until that feed exists it falls back to the older `/orders` and `/important` pair. The read token is kept in the iPhone Keychain, never in the script or the repo.

Run `overview.js` inside Scriptable once: it asks for the read token and stores it, and asks again if the server rejects it. The Hermes widget uses the same token.

It shows up to 5 items, one line each: the day, the time (or the date for anything older), the sender with a ★ if it matters, and the detail. Items are newest first; whatever doesn't fit is left off, starred or not. If Hermes hasn't updated the feed for 90 minutes (its `updated` time, not when the phone last fetched), the Inbox header says "Stale since 14:02" and the list stays as it was. If the server can't be reached it draws the last good copy, judged the same way; with nothing cached it says "No data". It stays white on navy like the rest, with no colour.

## Reminders widget

`reminders.js` reads Apple Reminders on the phone (no server). Run it once in Scriptable so iOS asks for Reminders access, then add a Scriptable widget and pick it.

One line per reminder, only on its day: reminders due on later days stay hidden until then. The time column shows the date when it's overdue, the time when it's due today ("—" for today without a time), and nothing for reminders without a due date, which come last, newest first. The header says how many are overdue, or due today. To show only some lists, put their names in the widget's Parameter field, comma-separated (`Shopping, Home`).

When the reminders shown come from more than one list, each line names its list on the right by its first three letters (Sho for Shopping). Tapping the widget opens Reminders. On the Lock Screen: the next three dated reminders (rectangular), the number due today or overdue (circular), the first one (inline).

## Events from Hermes

Each time the overview refreshes, it fetches `https://misc.mrdrr.uk/widget/api/calendar` (same read token as the Inbox) and adds Hermes's events to the default calendar (`SYNC_CALENDAR` in `lib-calendar.js` picks another). An event Hermes changes is updated in place; one already added is skipped. Nothing is ever deleted. What it remembers is in `swiss-calendar-sync.json` in Scriptable's local folder.

## Google Calendar

The overview reads whatever calendars the iPhone's Calendar app has. To show Google events, add the account (Settings → Apps → Calendar → Calendar Accounts → Add Account → Google). To leave calendars out, tap the overview's Calendar sign.

## Check before pushing

`node test/run.js` runs every widget against a stand-in for Scriptable's API and prints what each would draw. It catches crashes and rows that don't fit; it can't show how iOS renders them.
