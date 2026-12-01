// ThreeLinks Recreation app server. Zero dependencies: run with `node server.js`.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const ACTIVITIES = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "activities.json"), "utf8"));
const FACTS = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "facility.json"), "utf8"));
const chat = require("./chat.js");

// Passcodes: set these with environment variables before sharing the app with anyone.
const PINS = {
  staff: process.env.STAFF_PIN || "staff1234",
  volunteer: process.env.VOLUNTEER_PIN || "volunteer1234",
};
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// ---------- storage ----------
const newId = () => crypto.randomBytes(6).toString("hex");

function matchActivity(title) {
  const t = String(title || "").toLowerCase();
  for (const a of ACTIVITIES.activities) {
    if (a.keywords.some((k) => t.includes(k))) return a.key;
  }
  return "other";
}

function loadDb() {
  const reset = process.argv.includes("--reset-demo");
  if (fs.existsSync(DB_FILE) && !reset) return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  // First run (or --reset-demo): the real January 2025 calendar plus made-up sample data for Nov 2026 – Jan 2027.
  const demo = require("./data/demo-seed.js")(matchActivity, newId);
  const db = {
    secret: crypto.randomBytes(32).toString("hex"),
    demo: true,
    events: [...require("./data/seed.js")(matchActivity, newId), ...demo.events],
    logs: demo.logs,
  };
  saveDb(db);
  console.log(`Created ${path.relative(__dirname, DB_FILE)} with sample demo data (${demo.events.length} events, ${demo.logs.length} volunteer logs).`);
  return db;
}

function saveDb(d) {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
  fs.renameSync(tmp, DB_FILE); // atomic replace so a crash never leaves a half-written file
}

const db = loadDb();

// ---------- auth (signed tokens) ----------
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", db.secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verify(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", db.secret).update(body).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  return payload.exp > Date.now() ? payload : null;
}

function roleOf(req, url) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : url.searchParams.get("token");
  return verify(token)?.role || null;
}

const safeEqual = (a, b) => {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

// ---------- validation ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const validKey = (k) => ACTIVITIES.activities.some((a) => a.key === k);

function cleanEvent(b) {
  const allDay = Boolean(b.allDay);
  const e = {
    date: str(b.date, 10),
    time: allDay ? "" : str(b.time, 5),
    allDay,
    title: str(b.title, 120),
    activityKey: validKey(b.activityKey) ? b.activityKey : matchActivity(b.title),
    location: str(b.location, 80),
    note: str(b.note, 500),
    special: Boolean(b.special),
  };
  if (!DATE_RE.test(e.date)) throw new HttpError(400, "Date must be YYYY-MM-DD");
  if (!allDay && !TIME_RE.test(e.time)) throw new HttpError(400, "Time must be HH:MM");
  if (!e.title) throw new HttpError(400, "Title is required");
  return e;
}

const LOG_TYPES = ["Social visit", "Activity assist", "Outing / bus trip", "Event support", "Other"];

function cleanLog(b) {
  const mood = (v) => (v === "" || v == null ? null : Math.min(5, Math.max(1, Math.round(Number(v)))) || null);
  const l = {
    date: str(b.date, 10),
    volunteer: str(b.volunteer, 80),
    type: LOG_TYPES.includes(b.type) ? b.type : "Other",
    activityKey: validKey(b.activityKey) ? b.activityKey : "",
    resident: str(b.resident, 20), // initials / room only, never full names
    minutes: Math.min(720, Math.max(0, Math.round(Number(b.minutes) || 0))),
    moodBefore: mood(b.moodBefore),
    moodAfter: mood(b.moodAfter),
    notes: str(b.notes, 2000),
    followUp: Boolean(b.followUp),
    followUpNote: str(b.followUpNote, 500),
  };
  if (!DATE_RE.test(l.date)) throw new HttpError(400, "Date must be YYYY-MM-DD");
  if (!l.volunteer) throw new HttpError(400, "Volunteer name is required");
  if (!l.minutes) throw new HttpError(400, "Duration (minutes) is required");
  return l;
}

// ---------- helpers ----------
class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

function send(res, status, body, headers = {}) {
  const isStr = typeof body === "string";
  res.writeHead(status, {
    "Content-Type": isStr ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(isStr ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1e6) { reject(new HttpError(413, "Request too large")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new HttpError(400, "Invalid JSON")); }
    });
  });
}

function need(role, ...allowed) {
  if (!role) throw new HttpError(401, "Please sign in");
  if (!allowed.includes(role)) throw new HttpError(403, "Not allowed for your role");
}

const sortEvents = (a, b) => (a.date + (a.allDay ? "00:00" : a.time)).localeCompare(b.date + (b.allDay ? "00:00" : b.time));

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function icsEscape(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function buildIcs() {
  const actName = Object.fromEntries(ACTIVITIES.activities.map((a) => [a.key, a]));
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ThreeLinks Recreation//EN", "X-WR-CALNAME:ThreeLinks Recreation", "X-WR-TIMEZONE:America/Vancouver"];
  for (const e of db.events) {
    const d = e.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${e.id}@threelinks-rec`, `DTSTAMP:${stamp}`);
    if (e.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${d}`);
    } else {
      const [h, m] = e.time.split(":").map(Number);
      const end = h * 60 + m + 45;
      const endT = `${String(Math.floor(end / 60) % 24).padStart(2, "0")}${String(end % 60).padStart(2, "0")}00`;
      lines.push(`DTSTART;TZID=America/Vancouver:${d}T${e.time.replace(":", "")}00`, `DTEND;TZID=America/Vancouver:${d}T${endT}`);
    }
    const a = actName[e.activityKey];
    lines.push(`SUMMARY:${icsEscape(e.title)}`);
    if (a && !e.allDay) lines.push(`DESCRIPTION:${icsEscape(a.summary)}`);
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// Simple per-IP limit for the public chat endpoint (protects API costs when Claude mode is on).
const hits = new Map();
function rateLimit(req) {
  const ip = req.socket.remoteAddress || "?";
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= 20) throw new HttpError(429, "You're sending messages quickly. Please wait a moment and try again.");
  list.push(now);
  hits.set(ip, list);
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;
  const role = roleOf(req, url);
  let match;

  if (p === "/api/activities" && m === "GET") return send(res, 200, ACTIVITIES);

  if (p === "/api/info" && m === "GET") return send(res, 200, { ...FACTS, demo: Boolean(db.demo), assistant: chat.claudeEnabled() ? "claude" : "built-in" });

  // Public, aggregate-only numbers (no names or resident details).
  if (p === "/api/stats" && m === "GET") {
    const year = new Date().getFullYear().toString();
    const ytd = db.logs.filter((l) => l.date.startsWith(year));
    return send(res, 200, {
      volunteerHoursThisYear: Math.round(ytd.reduce((s, l) => s + l.minutes, 0) / 60),
      visitsThisYear: ytd.filter((l) => l.type === "Social visit").length,
      volunteers: new Set(db.logs.map((l) => l.volunteer)).size,
      activitiesThisMonth: db.events.filter((e) => !e.allDay && e.date.startsWith(new Date().toISOString().slice(0, 7))).length,
    });
  }

  if (p === "/api/chat" && m === "POST") {
    rateLimit(req);
    const { message, history } = await readBody(req);
    if (!str(message, 1000)) throw new HttpError(400, "Please type a question");
    return send(res, 200, await chat.reply(str(message, 1000), history, { db, lib: ACTIVITIES, facts: FACTS }));
  }

  if (p === "/api/login" && m === "POST") {
    const { pin } = await readBody(req);
    const r = Object.keys(PINS).find((k) => safeEqual(pin, PINS[k]));
    if (!r) throw new HttpError(401, "Incorrect passcode");
    return send(res, 200, { role: r, token: sign({ role: r, exp: Date.now() + TOKEN_TTL_MS }) });
  }

  if (p === "/api/me" && m === "GET") return send(res, 200, { role });

  // ----- events -----
  if (p === "/api/events" && m === "GET") {
    const month = url.searchParams.get("month");
    const list = month ? db.events.filter((e) => e.date.startsWith(month)) : db.events;
    return send(res, 200, [...list].sort(sortEvents));
  }

  if (p === "/api/months" && m === "GET") {
    return send(res, 200, [...new Set(db.events.map((e) => e.date.slice(0, 7)))].sort());
  }

  if (p === "/api/events" && m === "POST") {
    need(role, "staff");
    const e = { id: newId(), ...cleanEvent(await readBody(req)) };
    db.events.push(e);
    saveDb(db);
    return send(res, 201, e);
  }

  if ((match = p.match(/^\/api\/events\/([a-f0-9]+)$/))) {
    need(role, "staff");
    const i = db.events.findIndex((e) => e.id === match[1]);
    if (i < 0) throw new HttpError(404, "Event not found");
    if (m === "PUT") {
      db.events[i] = { id: db.events[i].id, ...cleanEvent(await readBody(req)) };
      saveDb(db);
      return send(res, 200, db.events[i]);
    }
    if (m === "DELETE") {
      db.events.splice(i, 1);
      saveDb(db);
      return send(res, 200, { ok: true });
    }
  }

  // Copy one week's schedule onto every matching weekday of a target month (only fills empty days).
  if (p === "/api/events/copy-week" && m === "POST") {
    need(role, "staff");
    const { weekStart, month } = await readBody(req);
    if (!DATE_RE.test(weekStart) || !MONTH_RE.test(month)) throw new HttpError(400, "Need weekStart (YYYY-MM-DD) and month (YYYY-MM)");
    const start = new Date(weekStart + "T12:00:00Z");
    const byWeekday = {};
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getTime() + i * 864e5);
      const iso = d.toISOString().slice(0, 10);
      byWeekday[d.getUTCDay()] = db.events.filter((e) => e.date === iso && !e.allDay);
    }
    const [y, mo] = month.split("-").map(Number);
    const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    let added = 0, skippedDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(Date.UTC(y, mo - 1, day, 12));
      const iso = d.toISOString().slice(0, 10);
      if (db.events.some((e) => e.date === iso && !e.allDay)) { skippedDays++; continue; }
      for (const src of byWeekday[d.getUTCDay()] || []) {
        db.events.push({ ...src, id: newId(), date: iso });
        added++;
      }
    }
    saveDb(db);
    return send(res, 200, { added, skippedDays });
  }

  if (p === "/api/calendar.ics" && m === "GET") {
    return send(res, 200, buildIcs(), { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="threelinks-recreation.ics"' });
  }

  // ----- volunteer logs -----
  if (p === "/api/logs" && m === "GET") {
    need(role, "staff", "volunteer");
    return send(res, 200, [...db.logs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)));
  }

  if (p === "/api/logs" && m === "POST") {
    need(role, "staff", "volunteer");
    const l = { id: newId(), createdAt: new Date().toISOString(), ...cleanLog(await readBody(req)) };
    db.logs.push(l);
    saveDb(db);
    return send(res, 201, l);
  }

  if ((match = p.match(/^\/api\/logs\/([a-f0-9]+)$/))) {
    need(role, "staff", "volunteer");
    const i = db.logs.findIndex((l) => l.id === match[1]);
    if (i < 0) throw new HttpError(404, "Log not found");
    if (m === "PUT") {
      db.logs[i] = { ...db.logs[i], ...cleanLog(await readBody(req)), updatedAt: new Date().toISOString() };
      saveDb(db);
      return send(res, 200, db.logs[i]);
    }
    if (m === "PATCH") { // staff marks a follow-up as handled
      need(role, "staff");
      db.logs[i].followUpDone = Boolean((await readBody(req)).followUpDone);
      saveDb(db);
      return send(res, 200, db.logs[i]);
    }
    if (m === "DELETE") {
      db.logs.splice(i, 1);
      saveDb(db);
      return send(res, 200, { ok: true });
    }
  }

  if (p === "/api/logs.csv" && m === "GET") {
    need(role, "staff", "volunteer");
    const cols = ["date", "volunteer", "type", "activityKey", "resident", "minutes", "moodBefore", "moodAfter", "notes", "followUp", "followUpNote", "followUpDone"];
    const rows = [cols.join(",")].concat([...db.logs].sort((a, b) => a.date.localeCompare(b.date)).map((l) => cols.map((c) => csvCell(l[c])).join(",")));
    return send(res, 200, rows.join("\n"), { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="volunteer-logs.csv"' });
  }

  throw new HttpError(404, "Not found");
}

// ---------- static files ----------
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json" };

function serveStatic(res, url) {
  const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, "Not found");
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    try {
      if (url.pathname.startsWith("/api/")) await api(req, res, url);
      else serveStatic(res, url);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      send(res, err.status || 500, { error: err instanceof HttpError ? err.message : "Server error" });
    }
  })
  .listen(PORT, () => {
    console.log(`\nThree Links Recreation is running at http://localhost:${PORT}`);
    console.log(`Chat assistant: ${chat.claudeEnabled() ? "Claude (ANTHROPIC_API_KEY found)" : "built-in answers (set ANTHROPIC_API_KEY to use Claude)"}`);
    if (!process.env.STAFF_PIN || !process.env.VOLUNTEER_PIN) {
      console.log("Using default passcodes (staff1234 / volunteer1234). Set STAFF_PIN and VOLUNTEER_PIN before sharing.\n");
    }
  });
