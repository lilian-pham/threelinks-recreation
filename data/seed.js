// Seed data: January 2025 Whiting Recreation Calendar, transcribed from the posted paper calendar.
// Format per entry: "h:mm Title". Times before 8 are treated as PM (the paper calendar omits am/pm).

const SUN = ["10:15 Noodle Exercises / Active Games", "11:15 Piano with James", "1:30 Discuss and Recall", "2:30 Tea Social", "3:15 Trivia / Word Games"];
const MON = ["10:15 Chair Exercises / Active Games", "11:00 Sensory Station", "1:30 5 Card Bingo", "2:30 Tea Social", "3:15 Shuffle Board"];
const TUE = ["9:30 Chair Exercises", "10:15 Hole in One Golf", "11:30 Music with Fion", "1:30 Puzzles, Crafts and Painting", "2:30 Tea Social", "3:30 Warm Hands / Manicure"];
const THU = ["9:30 Chair Exercises", "10:15 Bocce Ball", "11:15 Guitar with Lyra", "1:30 Puzzles, Crafts and Painting", "2:30 Tea Social", "3:00 Ping Pong Game"];
const FRI_BRETTON = ["9:30 Chair Exercises", "10:15 Bowling", "11:15 Piano with Bretton", "1:30 Prize Bingo", "2:30 Tea Social", "3:00 Movie Matinee"];
const FRI_COFFEE = ["9:30 Chair Exercises", "10:15 Bowling", "11:00 Coffee Corner", "1:30 Prize Bingo", "2:30 Tea Social", "3:00 Movie Matinee"];
const wed = (third, piano) => ["9:30 Chair Exercises", "10:15 Art Therapy with Natasha", third, ...(piano ? ["1:45 Piano with Chris"] : []), "2:30 Tea Social", "3:00 One to One Visit"];

const days = {
  1: ["9:30 Chair Exercises", "10:15 Art Therapy with Natasha", "11:15 Java Music Club", "2:00 New Year's Entertainment with Darcy Murdoch", "3:00 One to One Visit"],
  2: THU,
  3: ["9:30 Chair Exercises", "10:15 Bowling", "10:30 Catholic Mass", "11:15 Piano with Bretton", "1:30 Prize Bingo", "2:30 Tea Social", "3:00 Movie Matinee"],
  5: SUN, 6: MON, 7: TUE,
  8: wed("11:15 3Links Idol", false),
  9: THU, 10: FRI_COFFEE,
  12: SUN, 13: MON, 14: TUE,
  15: wed("11:15 Java Music Club", true),
  16: ["9:30 Chair Exercises", "10:15 Bocce Ball", "11:15 Guitar with Lyra", "2:00 Birthday Social with John Parsons", "3:00 Ping Pong Game"],
  17: FRI_BRETTON,
  18: ["9:30 Chair Exercises", "10:15 Basketball Pong", "11:00 Baking", "1:30 Puzzles, Arts and Crafts", "2:30 Tea Social", "3:30 Ping Pong"],
  19: SUN,
  20: ["10:15 Chair Exercises", "10:45 Active Games", "11:00 Sensory Station / One to One Visit", "1:30 Anglican Church Service", "2:30 Tea Social", "3:15 Shuffle Board"],
  21: TUE,
  22: wed("11:15 3Links Idol", true),
  23: ["9:30 Chair Exercises", "10:15 Bocce Ball", "11:00 Cooking Class", "11:15 Guitar with Lyra", "1:30 Puzzles, Crafts and Painting", "2:30 Tea Social", "3:00 Ping Pong Game"],
  24: FRI_COFFEE,
  26: SUN, 27: MON, 28: TUE,
  29: wed("11:15 Java Music Club", true),
  30: ["9:30 Chair Exercises", "10:15 Bocce Ball", "11:15 Guitar with Lyra", "1:30 Music around the World with Fion", "2:30 Tea Social", "3:00 Ping Pong Game"],
  31: FRI_BRETTON,
};

const notes = {
  1: "New Year's Day",
  19: "Activity Professionals Week",
  20: "Martin Luther King Jr. Day",
  29: "Lunar New Year (Year of the Snake)",
};

function to24h(t) {
  let [h, m] = t.split(":").map(Number);
  if (h < 8) h += 12;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

module.exports = function buildSeed(matchActivity, newId) {
  const events = [];
  for (const [d, list] of Object.entries(days)) {
    const date = `2025-01-${String(d).padStart(2, "0")}`;
    for (const entry of list) {
      const sp = entry.indexOf(" ");
      const title = entry.slice(sp + 1);
      events.push({ id: newId(), date, time: to24h(entry.slice(0, sp)), title, activityKey: matchActivity(title), location: "Whiting", note: "" });
    }
  }
  for (const [d, title] of Object.entries(notes)) {
    events.push({ id: newId(), date: `2025-01-${String(d).padStart(2, "0")}`, time: "", allDay: true, title, activityKey: "other", location: "", note: "" });
  }
  return events;
};
