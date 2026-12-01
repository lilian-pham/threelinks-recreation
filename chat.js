// "Ask Three Links" assistant.
// - Built-in mode (default): answers from the calendar, Activity Guide and facility facts. No internet or API key needed.
// - Claude mode: used automatically when ANTHROPIC_API_KEY is set and @anthropic-ai/sdk is installed.
//   Falls back to built-in mode on any error.

let Anthropic = null;
try { Anthropic = require("@anthropic-ai/sdk"); Anthropic = Anthropic.default || Anthropic; } catch { /* optional */ }

const DAY_MS = 864e5;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// Phrases people use -> activity keys. More specific entries first.
const SYNONYMS = [
  [["java"], "java-music-club"],
  [["karaoke", "idol", "sing-along", "sing along", "singing", "carol"], "singing"],
  [["tai chi", "chair exercise", "exercise", "stretch", "workout", "fitness"], "chair-exercise"],
  [["noodle", "active game", "balloon", "basketball pong"], "active-games"],
  [["bowling", "bocce", "golf", "shuffle", "ping pong", "table tennis", "sport"], "target-games"],
  [["art therapy", " art ", " arts "], "art-therapy"],
  [["puzzle", "craft", "paint", "decorat"], "crafts"],
  [["discuss", "recall", "reminisc", "memories", "memory lane", "life stories"], "reminiscence"],
  [["trivia", "word game", "quiz"], "trivia"],
  [["bingo"], "bingo"],
  [["sensory", "senses", "snoezelen"], "sensory"],
  [["manicure", "nail", "hand massage", "warm hands", "massage"], "hand-care"],
  [["birthday", " tea ", "teatime", "coffee"], "tea-social"],
  [["one to one", "one-to-one", "one on one", "1:1", "social visit", "companion"], "one-to-one"],
  [["movie", "film", "matinee", "cinema"], "movie"],
  [["bak", "cook", "gingerbread"], "cooking"],
  [["church", "mass", "faith", "spiritual", "religio", "pray", "worship", "remembrance"], "spiritual"],
  [[" bus ", " trip", "outing", "excursion", "lights tour"], "outing"],
  [["piano", "guitar", "music", "concert", "choir", "chime", "musician"], "music"],
];

const pad = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmtTime = (t) => { if (!t) return ""; let [h, m] = t.split(":").map(Number); const ap = h >= 12 ? "pm" : "am"; return `${h % 12 || 12}:${pad(m)} ${ap}`; };
const fmtDay = (iso) => parseIso(iso).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
const fmtDayLong = (iso) => parseIso(iso).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" });
const has = (t, words) => words.some((w) => t.includes(w));
const short = (a) => a.name.split(/ & | \(|,/)[0].trim();

function findActivity(t, lib) {
  for (const [words, key] of SYNONYMS) if (has(t, words)) return lib.activities.find((a) => a.key === key);
  return lib.activities.find((a) => a.key !== "other" && t.includes(a.name.toLowerCase()));
}

// Returns {from, to, label} (ISO dates, inclusive) or null.
function findRange(t, today) {
  const at = (n) => isoOf(new Date(today.getTime() + n * DAY_MS));
  if (has(t, ["today", "tonight", "right now", "this afternoon", "this morning", "happening now"])) return { from: at(0), to: at(0), label: "today" };
  if (t.includes("tomorrow")) return { from: at(1), to: at(1), label: "tomorrow" };
  if (t.includes("weekend")) { const s = (6 - today.getDay() + 7) % 7; return { from: at(s), to: at(s + 1), label: "this weekend" }; }
  if (t.includes("next week")) { const s = 7 - today.getDay(); return { from: at(s), to: at(s + 6), label: "next week" }; }
  if (t.includes("this week") || t.includes("week")) return { from: at(0), to: at(6 - today.getDay()), label: "this week" };
  if (t.includes("christmas")) { const y = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear(); return { from: `${y}-12-20`, to: `${y}-12-26`, label: "around Christmas" }; }
  if (has(t, ["new year"])) { const y = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear(); return { from: `${y}-12-31`, to: `${y + 1}-01-01`, label: "over New Year's" }; }
  for (let i = 0; i < 7; i++) if (t.includes(WEEKDAYS[i])) { const n = (i - today.getDay() + 7) % 7; return { from: at(n), to: at(n), label: fmtDayLong(at(n)) }; }
  return null;
}

const eventLine = (e) => `- **${fmtDay(e.date)}, ${fmtTime(e.time)}:** ${e.title}${e.location ? ` (${e.location})` : ""}`;

function ruleReply(message, { db, lib, facts }) {
  const t = ` ${String(message).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9:' -]/g, " ").replace(/\s+/g, " ")} `;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayIso = isoOf(today);
  const nowHm = `${pad(now.getHours())}:${pad(Math.max(0, now.getMinutes()))}`;
  const upcoming = db.events.filter((e) => !e.allDay && (e.date > todayIso || (e.date === todayIso && e.time >= nowHm))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const act = findActivity(t, lib);
  const range = findRange(t, today);
  const S = (reply, suggestions = []) => ({ reply, suggestions });

  // safety first: health questions go to the care team
  if (has(t, ["emergency", " fell ", " a fall ", "fallen", "injur", " pain ", " in pain", "medication", "medicine", " sick ", "doctor", "nurse", "diagnos"])) {
    return S(`For anything about a resident's health or care, please speak with the care team directly. The **Charge Nurse** can be reached at **${facts.chargeNurse}**. In an emergency, call **911**.\n\nI can help with activities, schedules and events.`, ["What's on today?"]);
  }
  if (/^\s*(hi|hello|hey|good (morning|afternoon|evening))\b/.test(t.trim()) && t.trim().split(" ").length <= 4) {
    return S(`Hello! 👋 I can tell you what's happening at ${facts.centre}, when activities run, and why they're good for residents. What would you like to know?`, ["What's on today?", "Upcoming special events", "Benefits of chair exercises", "How can I volunteer?"]);
  }
  if (has(t, ["thank", "thx", "appreciate"])) return S("You're very welcome! Is there anything else I can help with?", ["What's on this week?", "Upcoming special events"]);

  if (has(t, ["volunteer", "help out", "get involved", "give back", "apply"])) {
    return S(`We'd love your help! 💙 ${facts.volunteerInfo}\n\n[Apply to volunteer on the Three Links website](${facts.volunteerUrl})\n\nAlready a volunteer? Sign in and use the [Volunteer Log](#/log) to record your visits and hours.`, ["What do volunteers do?", "Benefits of one-to-one visits"]);
  }
  if (has(t, ["what do volunteers"])) return S("Volunteers lead or assist with activities like Bingo, bowling and crafts, help on bus outings, and make one-to-one social visits to residents who'd love some company.", ["How can I volunteer?"]);
  if (has(t, ["visiting hour", "visit hour", "when can i visit", "can i visit", "visitor"])) {
    return S(`I don't have current visiting hours, so please call the centre at **${facts.phone}** to confirm. Families are warmly welcome at many of our special events, and the daily **Tea Social at 2:30 pm** is a lovely time to drop by.`, ["Events families can join", "Upcoming special events"]);
  }
  if (has(t, ["phone", " call ", "contact", "address", "where are you", "located", "email", "directions", "parking"])) {
    return S(`**${facts.centre}**\n${facts.address}\n📞 ${facts.phone}\n✉️ ${facts.email}\n\nFor questions about activities, ask for the Recreation Department.`);
  }
  if (has(t, ["subscribe", "google calendar", "my calendar", "my phone", "ical", "calendar app"])) {
    return S("You can add our activity calendar to your phone and it will stay up to date automatically. Open the [Calendar](#/calendar) and tap **Add to my calendar**.");
  }
  if (has(t, ["about three links", "who are you", "mission", "history", "three links care"])) {
    return S(`${facts.about}\n\n*"${facts.tagline}"*`, ["How can I volunteer?", "What activities do you offer?"]);
  }
  if (has(t, ["family", "families", "join", "can i come", "bring"])) {
    const fam = upcoming.filter((e) => e.special && /famil/i.test(e.note + e.title)).slice(0, 5);
    return S(`${facts.familyInfo} Families are welcome to join in!${fam.length ? `\n\nComing up:\n${fam.map(eventLine).join("\n")}` : ""}\n\nThe daily **Tea Social (2:30 pm)** is also a great time to visit.`, ["Upcoming special events"]);
  }
  if (has(t, ["special", "upcoming", "coming up", "events", "party", "parties", "celebrat", "holiday"]) && !act) {
    const list = upcoming.filter((e) => e.special && (!range || (e.date >= range.from && e.date <= range.to))).slice(0, 6);
    return S(list.length ? `Here's what's coming up${range ? ` ${range.label}` : ""}: ✨\n${list.map(eventLine).join("\n")}\n\nSee everything on the [Calendar](#/calendar).` : "There are no special events posted for that time yet. Check the [Calendar](#/calendar) for the full schedule.", ["Events families can join", "Next bus trip"]);
  }
  if (has(t, ["what activities", "what do you offer", "what programs", "kinds of activities", "types of activities"])) {
    return S(`We run ${lib.activities.length - 1} kinds of programs across 7 areas of wellbeing: Move, Mind, Create, Music, Connect, Senses and Spirit. Some favourites are Chair Exercises, Bingo, live music, art therapy, baking and bus outings.\n\nBrowse them all in the [Activity Guide](#/guide).`, ["Benefits of sensory station", "When is bingo?"]);
  }

  const wantsWhy = has(t, ["why", "benefit", "good for", "help", "purpose", "research", "evidence", "study", "studies", "point of", "what is", "what's ", "whats ", "tell me about", "explain", "how does"]);
  const wantsWhen = has(t, ["when", "what time", "next", "schedule", "how often", "is there"]);

  if (act && wantsWhy && !wantsWhen) {
    const src = act.sources.map((k) => lib.sources[k]).filter(Boolean)[0];
    const next = upcoming.find((e) => e.activityKey === act.key);
    return S(`${act.icon} **${act.name}**: ${act.summary}\n\n**Why it matters:**\n${act.benefits.slice(0, 3).map((b) => `- ${b}`).join("\n")}${src ? `\n\n📚 Research: [${src.title}](${src.url})` : ""}${next ? `\n\nNext session: **${fmtDay(next.date)} at ${fmtTime(next.time)}**.` : ""}\n\n[Read the full guide →](#/guide/${act.key})`, [`Next ${short(act).toLowerCase()} session`, "What's on today?"]);
  }

  if (act) {
    let list = upcoming.filter((e) => e.activityKey === act.key);
    if (range) list = list.filter((e) => e.date >= range.from && e.date <= range.to);
    const shown = list.slice(0, 5);
    if (!shown.length) return S(`I couldn't find **${act.name}** ${range ? range.label : "on the upcoming calendar"}. Check the [Calendar](#/calendar) for the full schedule.`, [`Benefits of ${short(act).toLowerCase()}`]);
    return S(`${act.icon} **${act.name}**${range ? ` ${range.label}` : " is coming up"}:\n${shown.map(eventLine).join("\n")}${list.length > 5 ? `\n…and ${list.length - 5} more on the [Calendar](#/calendar).` : ""}\n\n${act.summary}`, [`Benefits of ${short(act).toLowerCase()}`]);
  }

  if (range) {
    const list = upcoming.filter((e) => e.date >= range.from && e.date <= range.to).concat(db.events.filter((e) => !e.allDay && e.date === todayIso && e.date >= range.from && e.date <= range.to && !upcoming.includes(e)));
    const notes = db.events.filter((e) => e.allDay && e.date >= range.from && e.date <= range.to).map((e) => e.title);
    if (!list.length) return S(`Nothing is posted for ${range.label} yet. Check back soon or see the [Calendar](#/calendar).`);
    if (range.from === range.to) {
      return S(`Here's ${range.label === "today" || range.label === "tomorrow" ? range.label : range.label}${notes.length ? ` (${notes.join(", ")})` : ""}:\n${list.sort((a, b) => a.time.localeCompare(b.time)).map((e) => `- **${fmtTime(e.time)}:** ${e.title}${e.special ? " ✨" : ""}`).join("\n")}\n\nTap any activity on the [Calendar](#/calendar) to learn its benefits.`, ["Upcoming special events", "Benefits of tea social"]);
    }
    const specials = list.filter((e) => e.special);
    return S(`There are **${list.length} activities** ${range.label}.${notes.length ? ` (${notes.join(", ")})` : ""}${specials.length ? `\n\nHighlights ✨\n${specials.slice(0, 6).map(eventLine).join("\n")}` : ""}\n\nEvery day includes exercise, music or games, and the 2:30 pm Tea Social. See the full schedule on the [Calendar](#/calendar).`);
  }

  return S("I'm not sure about that one, but I can help with:\n- what's happening on a given day\n- when an activity is next\n- why an activity is good for residents\n- volunteering and contact info\n\nFor anything else, please call the centre at **" + facts.phone + "**.", ["What's on today?", "Upcoming special events", "Benefits of sensory station", "How can I volunteer?"]);
}

// ---------- Claude mode ----------
let client = null;
function getClient() {
  if (!Anthropic || !process.env.ANTHROPIC_API_KEY) return null;
  return (client ||= new Anthropic());
}

function stableSystem(lib, facts) {
  const guide = lib.activities.map((a) => `## ${a.name} (${a.key})\n${a.summary}\nWhat happens: ${a.whatHappens}\nBenefits: ${a.benefits.join("; ")}\nSources: ${a.sources.map((k) => `${lib.sources[k].title} <${lib.sources[k].url}>`).join("; ")}`).join("\n\n");
  return `You are the friendly online assistant for the Recreation Department at ${facts.centre} (${facts.org}) in Vancouver, BC. You help residents' families, visitors and volunteers with questions about recreation activities, the schedule, and why activities benefit residents.

Facts about the centre (use only these; never invent other facts like visiting hours, prices or staff names):
${JSON.stringify(facts, null, 2)}

Rules:
- Keep answers short and warm: 2 to 6 sentences or a short bullet list. Many readers are older adults.
- Use only the schedule and Activity Guide given to you. If something isn't there, say you don't know and suggest calling ${facts.phone}.
- Never give medical advice or discuss any individual resident. For health or care questions, refer them to the Charge Nurse at ${facts.chargeNurse}, or 911 in an emergency.
- When you mention research, cite a source from the guide as a markdown link. Don't overstate evidence; if the guide says evidence is limited, say so.
- Formatting: plain text with **bold**, "- " bullet lists and [markdown links](url) only. App links: [Calendar](#/calendar), [Activity Guide](#/guide), [guide page](#/guide/<key>), [Volunteer Log](#/log).

# Activity Guide
${guide}`;
}

function scheduleBlock(db) {
  const now = new Date();
  const todayIso = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const endIso = isoOf(new Date(now.getTime() + 28 * DAY_MS));
  const rows = db.events.filter((e) => e.date >= todayIso && e.date <= endIso).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map((e) => `${e.date} ${e.allDay ? "(all day)" : fmtTime(e.time)} | ${e.title}${e.special ? " [special]" : ""}${e.location ? ` | ${e.location}` : ""}${e.note ? ` | ${e.note}` : ""}`);
  return `Current date and time: ${now.toLocaleString("en-CA", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}.\n\n# Schedule (next 4 weeks)\n${rows.join("\n") || "(nothing posted)"}`;
}

async function claudeReply(message, history, ctx) {
  const c = getClient();
  if (!c) return null;
  const messages = [];
  for (const h of (Array.isArray(history) ? history : []).slice(-8)) {
    if ((h.role === "user" || h.role === "assistant") && typeof h.text === "string" && h.text.trim()) {
      messages.push({ role: h.role, content: h.text.slice(0, 2000) });
    }
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  messages.push({ role: "user", content: String(message).slice(0, 1000) });

  const response = await c.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: [
      { type: "text", text: stableSystem(ctx.lib, ctx.facts), cache_control: { type: "ephemeral" } },
      { type: "text", text: scheduleBlock(ctx.db) },
    ],
    messages,
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return text ? { reply: text, suggestions: [] } : null;
}

async function reply(message, history, ctx) {
  try {
    const r = await claudeReply(message, history, ctx);
    if (r) return { ...r, mode: "claude" };
  } catch (err) {
    console.error("Claude chat failed, using built-in answers:", err.status || "", err.message);
  }
  return { ...ruleReply(message, ctx), mode: "built-in" };
}

module.exports = { reply, ruleReply, claudeEnabled: () => Boolean(getClient()) };
