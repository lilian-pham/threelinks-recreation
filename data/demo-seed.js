// SAMPLE DATA for demonstrations. Every event and log entry below is made up.
// Builds Nov 2026 – Jan 2027 from a weekly routine plus special events, and fictional volunteer logs.

const RANGE = { start: "2026-11-01", end: "2027-01-31" };

const MOVIES = ["Singin' in the Rain", "Roman Holiday", "The Sound of Music", "Casablanca", "Mary Poppins", "The Music Man", "It's a Wonderful Life", "White Christmas", "Miracle on 34th Street", "An Affair to Remember", "My Fair Lady", "Funny Girl", "The King and I"];

// [time, title, location] — weekday 0 = Sunday
const WEEK = {
  0: [["10:15", "Noodle Exercises & Active Games", "Main Lounge"], ["11:15", "Piano with James", "Main Lounge"], ["13:30", "Discuss & Recall", "Whiting Lounge"], ["14:30", "Tea Social", "Café Corner"], ["15:15", "Trivia & Word Games", "Activity Room"]],
  1: [["10:15", "Chair Exercises", "Main Lounge"], ["11:00", "Sensory Station", "Rebekah Lounge"], ["13:30", "5-Card Bingo", "Activity Room"], ["14:30", "Tea Social", "Café Corner"], ["15:15", "Shuffleboard", "Activity Room"]],
  2: [["09:30", "Chair Exercises", "Main Lounge"], ["10:15", "Hole-in-One Golf", "Activity Room"], ["11:30", "Music with Fion", "Main Lounge"], ["13:30", "Puzzles, Crafts & Painting", "Activity Room"], ["14:30", "Tea Social", "Café Corner"], ["15:30", "Warm Hands & Manicure", "Kinney Lounge"]],
  3: [["09:30", "Chair Exercises", "Main Lounge"], ["10:15", "Art Therapy with Natasha", "Activity Room"], ["11:15", "WED_ALT", "Main Lounge"], ["13:45", "Piano with Chris", "Main Lounge"], ["14:30", "Tea Social", "Café Corner"], ["15:00", "One-to-One Visits", "Resident rooms"]],
  4: [["09:30", "Seated Tai Chi", "Main Lounge"], ["10:15", "Bocce Ball", "Activity Room"], ["11:15", "Guitar with Lyra", "Main Lounge"], ["13:30", "Puzzles, Crafts & Painting", "Activity Room"], ["14:30", "Tea Social", "Café Corner"], ["15:00", "Ping Pong Game", "Activity Room"]],
  5: [["09:30", "Chair Exercises", "Main Lounge"], ["10:15", "Bowling", "Activity Room"], ["11:00", "FRI_ALT", "Café Corner"], ["13:30", "Prize Bingo", "Activity Room"], ["14:30", "Tea Social", "Café Corner"], ["15:00", "MOVIE", "Theatre Room"]],
  6: [["10:00", "Hand Chime Choir Practice", "Main Lounge"], ["10:45", "Basketball Pong", "Activity Room"], ["13:30", "Puzzles, Arts & Crafts", "Activity Room"], ["14:30", "Tea Social", "Café Corner"], ["15:15", "One-to-One Visits", "Resident rooms"]],
};

// Special events: [date, time | "", title, activityKey, location, note]
const SPECIALS = [
  ["2026-11-01", "", "Daylight Saving Time ends", "other"],
  ["2026-11-05", "13:30", "Bus Trip: Fall Colours Drive at Queen Elizabeth Park", "outing", "Front entrance", "Sign up with the recreation office. Wheelchair-accessible bus."],
  ["2026-11-07", "11:00", "Baking Club: Pumpkin Loaf", "cooking", "Activity Room"],
  ["2026-11-11", "", "Remembrance Day", "other"],
  ["2026-11-11", "10:45", "Remembrance Day Ceremony", "spiritual", "Main Lounge", "A moment of silence at 11:00 am, followed by poetry and music."],
  ["2026-11-13", "14:00", "Hand Chime Choir Performance", "music", "Main Lounge", "Families welcome!"],
  ["2026-11-19", "14:00", "November Birthday Social", "tea-social", "Café Corner", "Cake and live music for everyone celebrating this month."],
  ["2026-11-21", "11:00", "Baking Club: Apple Crumble", "cooking", "Activity Room"],
  ["2026-11-22", "13:30", "Family Fall Tea & Bake Sale", "tea-social", "Main Lounge", "Families welcome! Proceeds support resident outings."],
  ["2026-11-26", "10:30", "Bus Trip: Coffee & Scenic Drive along Spanish Banks", "outing", "Front entrance"],
  ["2026-12-01", "14:00", "Holiday Decorating Party", "crafts", "Main Lounge", "Help us deck the halls! Families welcome."],
  ["2026-12-03", "16:30", "Bus Trip: Holiday Lights Tour", "outing", "Front entrance", "Warm drinks provided. Please dress warmly."],
  ["2026-12-04", "", "Hanukkah begins at sundown", "other"],
  ["2026-12-05", "11:00", "Baking Club: Holiday Shortbread", "cooking", "Activity Room"],
  ["2026-12-07", "14:00", "Hanukkah Celebration with Latkes & Music", "other", "Café Corner", "Families welcome!"],
  ["2026-12-09", "14:00", "Elementary School Choir Carolling Visit", "music", "Main Lounge"],
  ["2026-12-12", "11:00", "Gingerbread House Baking", "cooking", "Activity Room"],
  ["2026-12-15", "14:00", "December Birthday Social", "tea-social", "Café Corner"],
  ["2026-12-17", "14:00", "Family Holiday Party", "other", "Main Lounge", "Our biggest event of the year: music, treats and a special visitor in red! Please RSVP to the recreation office."],
  ["2026-12-19", "11:00", "Baking Club: Holiday Cookies", "cooking", "Activity Room"],
  ["2026-12-20", "14:00", "Christmas Carol Sing-Along", "singing", "Main Lounge"],
  ["2026-12-21", "", "Winter Solstice", "other"],
  ["2026-12-24", "", "Christmas Eve", "other"],
  ["2026-12-24", "14:00", "Christmas Eve Hand Chime Concert", "music", "Main Lounge", "Families welcome!"],
  ["2026-12-25", "", "Christmas Day", "other"],
  ["2026-12-25", "11:00", "Christmas Morning Carols & Gift Delivery", "music", "All units"],
  ["2026-12-26", "", "Boxing Day", "other"],
  ["2026-12-31", "", "New Year's Eve", "other"],
  ["2026-12-31", "14:00", "\"Noon Year's Eve\" Countdown Party", "other", "Main Lounge", "Party hats, sparkling juice and a countdown to 3:00 pm!"],
  ["2027-01-01", "", "New Year's Day", "other"],
  ["2027-01-01", "14:00", "New Year's Day Concert", "music", "Main Lounge"],
  ["2027-01-08", "13:30", "Bus Trip: Winter Drive & Hot Chocolate", "outing", "Front entrance"],
  ["2027-01-09", "11:00", "Baking Club: Cinnamon Buns", "cooking", "Activity Room"],
  ["2027-01-14", "14:00", "Hand Chime Choir: New Season Kick-off", "music", "Main Lounge"],
  ["2027-01-21", "14:00", "January Birthday Social", "tea-social", "Café Corner"],
  ["2027-01-23", "11:00", "Baking Club: Banana Bread", "cooking", "Activity Room"],
  ["2027-01-25", "14:00", "Robbie Burns Day Tea with Bagpiper", "music", "Main Lounge", "Shortbread, tea and a live bagpiper."],
  ["2027-01-28", "10:30", "Bus Trip: Lunch Outing", "outing", "Front entrance", "Limited seats. Sign up by Jan 21."],
];

const VOLUNTEERS = ["Maya Chen", "Daniel Okafor", "Priya Sandhu", "Ethan Wong", "Sofia Reyes"];
const RESIDENTS = ["Rm 104", "Rm 112", "Rm 118", "Rm 207", "Rm 214", "Rm 221", "Rm 305", "Rm 311", "Rm 318", "Rm 322"];
const VISIT_NOTES = [
  "Looked through photo albums together and talked about growing up on a farm. Lots of smiles.",
  "Played two rounds of crib. Very competitive, won both games!",
  "Read the newspaper aloud and chatted about the Canucks game.",
  "Listened to old jazz records on my phone. They hummed along to every song.",
  "Went for a short wheelchair walk around the courtyard garden.",
  "Talked about their career as a schoolteacher and favourite students.",
  "Helped write a holiday card to their grandchildren.",
  "Quiet visit. Mostly held hands and listened to music. Seemed calmer by the end.",
  "Worked on a 300-piece jigsaw puzzle together.",
  "Shared recipes. They explained how to make their family's perogies.",
];
const ASSIST = [
  ["bingo", "Called numbers and helped residents with large-print cards at Prize Bingo."],
  ["target-games", "Set up bowling pins and cheered on players. Great turnout today."],
  ["crafts", "Helped with painting and seasonal crafts at the activity table."],
  ["chair-exercise", "Assisted with chair exercises and demonstrated movements for residents with hearing difficulty."],
  ["music", "Helped residents to the lounge for live piano and handed out song sheets."],
  ["cooking", "Helped measure and mix ingredients at Baking Club."],
  ["tea-social", "Served tea and cookies and sat with residents who were new to the unit."],
];

// small seeded PRNG so the demo looks the same every time
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); }

const iso = (d) => d.toISOString().slice(0, 10);

module.exports = function buildDemo(matchActivity, newId) {
  const r = rng(42);
  const events = [];
  const start = new Date(RANGE.start + "T12:00:00Z");
  const end = new Date(RANGE.end + "T12:00:00Z");
  let wed = 0, fri = 0, movie = 0;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = iso(d);
    const dow = d.getUTCDay();
    const isDecember = date.slice(5, 7) === "12";
    for (const [time, t, location] of WEEK[dow]) {
      let title = t;
      if (t === "WED_ALT") title = wed++ % 2 ? "3Links Idol (Karaoke)" : "Java Music Club";
      if (t === "FRI_ALT") title = fri++ % 2 ? "Piano with Bretton" : "Coffee Corner";
      if (t === "MOVIE") {
        const pool = isDecember ? ["It's a Wonderful Life", "White Christmas", "Miracle on 34th Street", "The Sound of Music"] : MOVIES.filter((m) => !["It's a Wonderful Life", "White Christmas", "Miracle on 34th Street"].includes(m));
        title = `Movie Matinee: ${pool[movie++ % pool.length]}`;
      }
      events.push({ id: newId(), date, time, title, activityKey: matchActivity(title), location, note: "", special: false });
    }
  }
  for (const [date, time, title, activityKey, location = "", note = ""] of SPECIALS) {
    if (time) {
      // a special event replaces any routine activity that starts within 45 minutes of it
      const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if (e.date === date && !e.allDay && !e.special && Math.abs(toMin(e.time) - toMin(time)) < 45) events.splice(i, 1);
      }
      events.push({ id: newId(), date, time, title, activityKey, location, note, special: true });
    } else {
      events.push({ id: newId(), date, time: "", allDay: true, title, activityKey: "other", location: "", note: "" });
    }
  }

  // fictional volunteer logs, Sept 1 – Nov 29, 2026
  const logs = [];
  const logStart = new Date("2026-09-01T12:00:00Z");
  const logEnd = new Date("2026-11-29T12:00:00Z");
  for (let d = new Date(logStart); d <= logEnd; d.setUTCDate(d.getUTCDate() + 1)) {
    for (const v of VOLUNTEERS) {
      if (r() > 0.17) continue; // each volunteer comes ~1-2x a week
      const social = r() < 0.6;
      const before = 2 + Math.floor(r() * 2);
      const after = Math.min(5, before + (r() < 0.8 ? 1 + Math.floor(r() * 2) : 0));
      let activityKey, notes, type, resident = "";
      if (social) {
        type = "Social visit"; activityKey = "one-to-one";
        notes = VISIT_NOTES[Math.floor(r() * VISIT_NOTES.length)];
        resident = RESIDENTS[Math.floor(r() * RESIDENTS.length)];
      } else {
        const a = ASSIST[Math.floor(r() * ASSIST.length)];
        type = "Activity assist"; activityKey = a[0]; notes = a[1];
      }
      logs.push({
        id: newId(), createdAt: iso(d) + "T22:00:00.000Z", date: iso(d), volunteer: v, type, activityKey, resident,
        minutes: [30, 45, 60, 60, 90][Math.floor(r() * 5)],
        moodBefore: social ? before : null, moodAfter: social ? after : null,
        notes, followUp: false, followUpNote: "",
      });
    }
  }
  // a few follow-up flags so the staff view has something to show
  const flag = (i, note, done) => { const l = logs[logs.length - 1 - i]; if (l) Object.assign(l, { followUp: true, followUpNote: note, followUpDone: done }); };
  flag(1, "Mentioned feeling lonely since roommate moved. Could use extra visits.", false);
  flag(4, "Asked if they could join the next bus trip.", false);
  flag(12, "Asked about getting large-print books.", true);
  logs.push({ id: newId(), createdAt: "2026-11-27T22:00:00.000Z", date: "2026-11-27", volunteer: "Maya Chen", type: "Outing / bus trip", activityKey: "outing", resident: "", minutes: 150, moodBefore: null, moodAfter: null, notes: "Helped 8 residents on the Spanish Banks drive. Stopped for coffee. Everyone loved the ocean view.", followUp: false, followUpNote: "" });
  return { events, logs };
};
