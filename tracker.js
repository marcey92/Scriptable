const H = importModule("lib-habits");

// "Tracker": every habit's recent days, filling the widget (drawLog in lib-habits.js): each habit's name and
// how many of the days shown it was done, then the overview's boxes across the whole width, oldest first,
// today last, as many lines as the height allows (large: 4 habits get 80 days each).
// Put habit names in the widget's Parameter (Edit Widget), comma-separated ("Anki, Meditate"), to choose
// which and in what order; empty = every habit in HABITS.
// Taps: a habit's boxes tick today, its name fixes earlier days, the rest of the widget opens the history
// (running the script in the app opens it too: every habit back to its first tick).
// Lock Screen: the overview's habits (or the Parameter's) as rows of recent days, today's boxes, or "Habits 2/4".
await H.runTracker();   // all of it lives in lib-habits.js, shared with habit-grid.js
