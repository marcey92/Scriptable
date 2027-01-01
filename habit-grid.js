const H = importModule("lib-habits");

// "Habit grid": the tracker under this script's old name, kept so widgets set up with it (the Lock Screen
// one especially) keep updating. Same as tracker.js in every size; see lib-habits.js.
await H.runTracker();
