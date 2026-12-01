"use strict";

// ---------- state & helpers ----------
const S = {
  lib: null,      // { activities, categories, sources }
  act: {},        // key -> activity
  info: {},       // facility facts
  auth: JSON.parse(localStorage.getItem("tl-auth") || "null"),
  filter: null,   // category key or null
  view: localStorage.getItem("tl-view") || "month",
};

const $ = (sel, el = document) => el.querySelector(sel);
const main = $("#main");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = () => isoDate(new Date());
const parseIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const monthLabel = (ym) => parseIso(ym + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" });
const dayLabel = (iso, opts = { weekday: "long", month: "long", day: "numeric" }) => parseIso(iso).toLocaleDateString(undefined, opts);
const shiftMonth = (ym, n) => { const d = parseIso(ym + "-01"); d.setMonth(d.getMonth() + n); return isoDate(d).slice(0, 7); };
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const nowMin = () => new Date().getHours() * 60 + new Date().getMinutes();
function fmtTime(t) {
  if (!t) return "";
  let [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  return `${h % 12 || 12}:${pad(m)} ${ap}`;
}
const role = () => S.auth?.role || null;
const actOf = (e) => S.act[e.activityKey] || S.act.other;
const catColor = (key) => S.lib.categories[S.act[key]?.category]?.color || "#777";

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}

async function api(path, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  if (S.auth?.token) headers.Authorization = `Bearer ${S.auth.token}`;
  const res = await fetch(path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (res.status === 401 && S.auth) setAuth(null);
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function setAuth(a) {
  S.auth = a;
  if (a) localStorage.setItem("tl-auth", JSON.stringify(a));
  else localStorage.removeItem("tl-auth");
  renderAuth();
}

function renderAuth() {
  const slot = $("#auth-slot");
  if (role()) {
    slot.innerHTML = `<span class="role-pill">${esc(role())}</span><button class="btn-sm" id="signout">Sign out</button>`;
    $("#signout").onclick = () => { setAuth(null); toast("Signed out"); route(); };
  } else {
    slot.innerHTML = `<a class="btn btn-sm btn-primary" href="#/login">Staff &amp; volunteer sign in</a>`;
  }
}

// Tiny, safe markdown: **bold**, *italic*, [links](url), "- " lists, paragraphs.
function md(text) {
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|#\/[^\s)]*|mailto:[^\s)]+|tel:[^\s)]+)\)/g, (_, t, u) =>
      `<a href="${u}"${u.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${t}</a>`);
  const out = [];
  let list = null;
  for (const line of String(text).split("\n")) {
    if (/^\s*[-•]\s+/.test(line)) { (list ||= []).push(`<li>${inline(line.replace(/^\s*[-•]\s+/, ""))}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}

// ---------- modal ----------
const modal = $("#modal");
function openModal(html, color) {
  $("#modal-body").innerHTML = `${color ? `<div class="modal-stripe" style="--c:${color}"></div>` : ""}<button class="modal-close ghost" aria-label="Close">✕</button>${html}`;
  $(".modal-close", modal).onclick = closeModal;
  modal.showModal();
}
function closeModal() { if (modal.open) modal.close(); }
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

// ---------- mobile menu ----------
const menuBtn = $("#menu-btn");
const nav = $("#site-nav");
menuBtn.onclick = () => {
  const open = !nav.classList.contains("open");
  nav.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", open);
};
nav.addEventListener("click", (e) => { if (e.target.closest("a")) { nav.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); } });

// ---------- router ----------
async function route() {
  const [view = "", arg = ""] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  const navKey = view === "report" ? "log" : view || "home";
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === navKey));
  closeModal();
  try {
    if (view === "calendar") await renderCalendar(arg);
    else if (view === "guide") await renderGuide(arg);
    else if (view === "log") await renderLog();
    else if (view === "report") await renderReport(arg);
    else if (view === "login") renderLogin(arg);
    else await renderHome();
  } catch (err) {
    main.innerHTML = `<div class="wrap page"><div class="card"><h2>Something went wrong</h2><p>${esc(err.message)}</p></div></div>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---------- shared event UI ----------
function sourcesHtml(a) {
  return `<ul class="sources">${a.sources.map((k) => S.lib.sources[k]).filter(Boolean).map((s) =>
    `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a><div class="muted small">${esc(s.publisher)}</div></li>`).join("")}</ul>`;
}

function showEvent(e, onChange) {
  if (!e) return;
  const a = actOf(e);
  const cat = S.lib.categories[a.category];
  const staff = role() === "staff";
  const head = `<p class="row" style="gap:.4rem;margin-bottom:.6rem">${e.allDay ? "" : `<span class="chip" style="--c:${cat.color}">${a.icon} ${esc(cat.label)}</span>`}${e.special ? `<span class="tag-special">✨ Special event</span>` : ""}</p>
    <h2 id="modal-title">${esc(e.title)}</h2>
    <p class="muted">${esc(dayLabel(e.date))}${e.allDay ? "" : ` · ${fmtTime(e.time)}`}${e.location ? ` · ${esc(e.location)}` : ""}</p>
    ${e.note ? `<p class="notice">${esc(e.note)}</p>` : ""}`;
  const staffBtns = staff ? `<div class="row" style="margin-top:1.25rem"><button id="ev-edit">Edit</button><button class="danger" id="ev-del">Delete</button></div>` : "";
  if (e.allDay) openModal(head + staffBtns);
  else openModal(`${head}
      <p style="font-size:1.05rem"><strong>${esc(a.summary)}</strong></p>
      <h3>Why it matters</h3>
      <ul class="benefits" style="--c:${cat.color}">${a.benefits.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
      <p class="tip" style="margin-top:1rem">💬 <strong>For families:</strong> ${esc(a.familyTip)}</p>
      <h3>The research</h3>${sourcesHtml(a)}
      <p style="margin-top:1rem"><a href="#/guide/${a.key}">Read the full guide to ${esc(a.name)} →</a></p>
      ${staffBtns}`, cat.color);
  if (staff) {
    $("#ev-edit").onclick = () => eventForm(e, onChange);
    $("#ev-del").onclick = async () => {
      if (!confirm(`Delete "${e.title}" on ${dayLabel(e.date)}?`)) return;
      await api(`/api/events/${e.id}`, { method: "DELETE" });
      closeModal(); toast("Deleted"); onChange?.();
    };
  }
}

function eventForm(e, onChange) {
  const editing = Boolean(e.id);
  const opts = S.lib.activities.map((a) => `<option value="${a.key}" ${a.key === e.activityKey ? "selected" : ""}>${a.icon} ${esc(a.name)}</option>`).join("");
  openModal(`<h2 id="modal-title">${editing ? "Edit activity" : "Add activity"}</h2>
    <form id="ev-form">
      <div class="field"><label for="f-title">Title</label><input id="f-title" name="title" required maxlength="120" value="${esc(e.title)}" placeholder="e.g. Prize Bingo"></div>
      <div class="form-grid">
        <div class="field"><label for="f-date">Date</label><input id="f-date" type="date" name="date" required value="${esc(e.date)}"></div>
        <div class="field"><label for="f-time">Time</label><input id="f-time" type="time" name="time" value="${esc(e.time || "10:00")}"></div>
      </div>
      <div class="field"><label for="f-act">Activity type <span class="hint">(controls the benefits families see)</span></label><select id="f-act" name="activityKey">${opts}</select></div>
      <div class="field"><label for="f-loc">Location</label><input id="f-loc" name="location" maxlength="80" value="${esc(e.location)}" placeholder="e.g. Main Lounge"></div>
      <div class="field"><label for="f-note">Note for families <span class="hint">(optional)</span></label><input id="f-note" name="note" maxlength="500" value="${esc(e.note)}"></div>
      <div class="field"><label class="check"><input type="checkbox" name="special" ${e.special ? "checked" : ""}> ✨ Highlight as a special event</label></div>
      <div class="field"><label class="check"><input type="checkbox" name="allDay" ${e.allDay ? "checked" : ""}> All-day note (holiday or observance, no time)</label></div>
      <div class="row"><button class="primary">${editing ? "Save changes" : "Add activity"}</button><button type="button" id="ev-cancel">Cancel</button></div>
    </form>`);
  const form = $("#ev-form");
  const f = form.elements;
  let pickedType = editing;
  f.activityKey.onchange = () => (pickedType = true);
  f.title.oninput = () => {
    if (pickedType) return;
    const t = f.title.value.toLowerCase();
    const hit = S.lib.activities.find((a) => a.keywords.some((k) => t.includes(k)));
    f.activityKey.value = hit ? hit.key : "other";
  };
  $("#ev-cancel").onclick = closeModal;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const body = { title: f.title.value, date: f.date.value, time: f.time.value, allDay: f.allDay.checked, special: f.special.checked, activityKey: f.activityKey.value, location: f.location.value, note: f.note.value };
    try {
      await api(editing ? `/api/events/${e.id}` : "/api/events", { method: editing ? "PUT" : "POST", body });
      closeModal(); toast(editing ? "Saved" : "Added");
      onChange?.(body.date.slice(0, 7));
    } catch (err) { toast(err.message); }
  };
}

function showSubscribe() {
  const url = `${location.origin}/api/calendar.ics`;
  openModal(`<h2 id="modal-title">Add our calendar to your phone</h2>
    <p>Subscribe once and every activity will appear in your own calendar app, updating automatically when the schedule changes.</p>
    <div class="field"><label for="ics">Calendar link</label><input id="ics" readonly value="${esc(url)}"></div>
    <div class="row"><button class="primary" id="copy-ics">Copy link</button><a class="btn" href="${esc(url.replace(/^https?/, "webcal"))}">Open in Calendar app</a></div>
    <ul class="small muted" style="margin-top:1rem">
      <li><b>Google Calendar:</b> Other calendars ＋ → From URL → paste the link.</li>
      <li><b>iPhone:</b> Settings → Calendar → Accounts → Add Subscribed Calendar.</li>
    </ul>`);
  $("#copy-ics").onclick = () => navigator.clipboard.writeText(url).then(() => toast("Link copied"));
}

// ---------- home ----------
async function renderHome() {
  const month = todayIso().slice(0, 7);
  const [cur, next, stats] = await Promise.all([api(`/api/events?month=${month}`), api(`/api/events?month=${shiftMonth(month, 1)}`), api("/api/stats")]);
  const events = [...cur, ...next];
  const today = todayIso();
  const timed = events.filter((e) => !e.allDay);
  let dayIso = today;
  let list = timed.filter((e) => e.date === today);
  if (!list.length || toMin(list[list.length - 1].time) + 45 < nowMin()) {
    const nextEv = timed.find((e) => e.date > today);
    if (nextEv) { dayIso = nextEv.date; list = timed.filter((e) => e.date === dayIso); }
  }
  const isToday = dayIso === today;
  const notes = events.filter((e) => e.allDay && e.date === dayIso).map((e) => e.title);
  const specials = timed.filter((e) => e.special && (e.date > today || (e.date === today && toMin(e.time) + 45 >= nowMin()))).slice(0, 6);

  const rowsHtml = list.map((e) => {
    const start = toMin(e.time);
    const now = isToday && nowMin() >= start && nowMin() < start + 45;
    const past = isToday && nowMin() >= start + 45;
    return `<li><button class="today-row ${now ? "now" : ""} ${past ? "past" : ""}" data-ev="${e.id}" style="--c:${catColor(e.activityKey)}">
      <span class="time">${fmtTime(e.time)}</span>
      <span class="title">${esc(e.title)}${now ? `<span class="now-badge">Now</span>` : ""}${e.special ? " ✨" : ""}</span>
      <span class="dot" aria-hidden="true"></span></button></li>`;
  }).join("");

  const cats = Object.entries(S.lib.categories).map(([k, c]) => {
    const acts = S.lib.activities.filter((a) => a.category === k && a.key !== "other");
    return `<a class="cat-tile" href="#/guide" style="--c:${c.color}"><div class="icons" aria-hidden="true">${acts.map((a) => a.icon).join("")}</div>
      <h3>${esc(c.label)}</h3><p>${acts.map((a) => esc(a.name.split(" (")[0])).join(" · ")}</p></a>`;
  }).join("");

  const mon = (iso) => parseIso(iso).toLocaleDateString(undefined, { month: "short" });
  main.innerHTML = `
  <section class="hero"><div class="wrap hero-grid">
    <div class="hero-panel">
      <span class="eyebrow">Three Links Care Centre · Recreation</span>
      <h1>Every day, something to look forward to</h1>
      <p>Daily activities that encourage socialization, growth and achievement, from chair exercises and live music to bingo, baking and bus outings.</p>
      <div class="hero-actions">
        <a class="btn btn-white" href="#/calendar">📅 View the calendar</a>
        <a class="btn btn-ghost-light" href="#/guide">Why activities matter</a>
      </div>
      <div class="hero-facts">
        <div><strong>${stats.activitiesThisMonth}</strong>activities this month</div>
        <div><strong>7</strong>areas of wellbeing</div>
        <div><strong>${Object.keys(S.lib.sources).length}</strong>research sources</div>
      </div>
    </div>
    <div class="card today-card">
      <div class="today-head">
        <div><span class="eyebrow">${isToday ? "Happening today" : "Coming up next"}</span><h2>${esc(dayLabel(dayIso))}</h2>${notes.length ? `<div class="small" style="color:var(--blue-dark);font-weight:700;font-style:italic">${esc(notes.join(" · "))}</div>` : ""}</div>
        <a class="small" href="#/calendar">Full calendar →</a>
      </div>
      ${list.length ? `<ul class="today-list">${rowsHtml}</ul>` : `<p class="muted">No activities posted yet.</p>`}
      <p class="small muted" style="margin:.75rem 0 0">Tap an activity to see what happens and how it helps.</p>
    </div>
  </div></section>

  ${specials.length ? `<section class="section"><div class="wrap">
    <div class="section-head"><div><span class="eyebrow">Mark your calendar</span><h2>Upcoming special events</h2></div><a class="btn" href="#/calendar">See all events</a></div>
    <div class="events-grid">${specials.map((e) => `<button class="event-card" data-ev="${e.id}">
      <span class="date-badge"><span class="m">${esc(mon(e.date))}</span><span class="d">${parseIso(e.date).getDate()}</span></span>
      <span><h3>${esc(e.title)}</h3><p>${esc(dayLabel(e.date, { weekday: "long" }))} · ${fmtTime(e.time)}${e.location ? ` · ${esc(e.location)}` : ""}</p>
      ${/famil/i.test(e.note) ? `<p style="color:var(--blue);font-weight:700;margin-top:.3rem">Families welcome</p>` : ""}</span></button>`).join("")}</div>
  </div></section>` : ""}

  <section class="section" style="padding-top:0"><div class="wrap">
    <div class="section-head"><div><span class="eyebrow">Activity Guide</span><h2>Wellbeing in every activity</h2></div>
      <p class="muted">Each program supports residents' physical, mental and social health, backed by research. Explore what each one does.</p></div>
    <div class="cats">${cats}</div>
  </div></section>

  <section class="section" style="padding-top:0"><div class="wrap">
    <div class="section-head"><div><span class="eyebrow">For families</span><h2>Stay connected to your loved one's day</h2></div></div>
    <div class="split">
      <div class="feature"><div class="ic">📅</div><h3>Add it to your phone</h3><p>Subscribe once and our activity schedule shows up in your own calendar, always up to date.</p><button id="home-sub">Subscribe to calendar</button></div>
      <div class="feature"><div class="ic">✨</div><h3>Join special events</h3><p>Many celebrations are open to families. The daily 2:30 pm Tea Social is a lovely time to visit.</p><a class="btn" href="#/calendar">See events</a></div>
      <div class="feature"><div class="ic">💬</div><h3>Ask us anything</h3><p>Our assistant can tell you what's on, when activities run, and why they help residents.</p><button id="home-chat">Open the assistant</button></div>
    </div>
  </div></section>

  <section class="section" style="padding-top:0"><div class="wrap">
    <div class="band">
      <div><span class="eyebrow">Volunteer with us</span><h2>Make someone's day</h2>
        <p>Volunteers lead activities, help on outings, and make one-to-one social visits. Volunteers log every visit here, so the recreation team can see who's been visited and follow up when needed.</p>
        <div class="row"><a class="btn btn-white" href="${esc(S.info.volunteerUrl)}" target="_blank" rel="noopener">Apply to volunteer ↗</a><a class="btn btn-ghost-light" href="#/log">Volunteer sign in</a></div></div>
      <div class="band-stats">
        <div class="band-stat"><strong>${stats.volunteerHoursThisYear}</strong><span>volunteer hours this year</span></div>
        <div class="band-stat"><strong>${stats.visitsThisYear}</strong><span>one-to-one social visits</span></div>
        <div class="band-stat"><strong>${stats.volunteers}</strong><span>active volunteers</span></div>
        <div class="band-stat"><strong>16+</strong><span>minimum volunteer age</span></div>
      </div>
    </div>
  </div></section>`;

  main.querySelectorAll("[data-ev]").forEach((b) => (b.onclick = () => showEvent(events.find((e) => e.id === b.dataset.ev), renderHome)));
  $("#home-sub").onclick = showSubscribe;
  $("#home-chat").onclick = () => Chat.open();
}

// ---------- calendar ----------
async function renderCalendar(month) {
  if (!/^\d{4}-\d{2}$/.test(month)) month = todayIso().slice(0, 7);
  const [events, months] = await Promise.all([api(`/api/events?month=${month}`), api("/api/months")]);
  const byDate = {};
  for (const e of events) (byDate[e.date] ||= []).push(e);
  const isStaff = role() === "staff";
  const today = todayIso();
  const rerender = (m) => renderCalendar(m || month);

  let emptyBanner = "";
  if (!events.length) {
    const latest = months.filter((m) => m <= month).pop() || months[months.length - 1];
    emptyBanner = `<div class="banner" style="margin-bottom:1rem">No activities have been posted for ${esc(monthLabel(month))} yet.
      ${latest ? ` See <a href="#/calendar/${latest}">${esc(monthLabel(latest))}</a>.` : ""}${isStaff ? " As staff, you can add activities or copy a week below." : ""}</div>`;
  }

  const filters = `<div class="filters" role="group" aria-label="Filter by type">
    <button aria-pressed="${!S.filter}" data-filter="">All</button>
    ${Object.entries(S.lib.categories).map(([k, c]) => `<button style="--c:${c.color}" aria-pressed="${S.filter === k}" data-filter="${k}">${esc(c.label)}</button>`).join("")}
  </div>`;

  const dim = (e) => S.filter && actOf(e).category !== S.filter;
  const evBtn = (e) => `<button class="ev ${e.special ? "special" : ""} ${dim(e) ? "dim" : ""}" style="--c:${catColor(e.activityKey)}" data-ev="${e.id}"><b>${fmtTime(e.time).replace(" ", " ")}</b> ${e.special ? "✨ " : ""}${esc(e.title)}</button>`;

  // month grid
  const first = parseIso(month + "-01");
  const start = new Date(first); start.setDate(1 - first.getDay());
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (i >= 35 && d.getMonth() !== first.getMonth()) break;
    const iso = isoDate(d);
    const inMonth = d.getMonth() === first.getMonth();
    const list = inMonth ? byDate[iso] || [] : [];
    cells.push(`<div class="day ${inMonth ? "" : "out"} ${inMonth && iso === today ? "is-today" : ""}">
      <div class="day-num"><span>${inMonth ? d.getDate() : ""}</span>${isStaff && inMonth ? `<button class="ghost no-print" data-add="${iso}" aria-label="Add activity on ${esc(dayLabel(iso))}">＋</button>` : ""}</div>
      ${list.filter((e) => e.allDay).map((n) => `<button class="ev note" data-ev="${n.id}">${esc(n.title)}</button>`).join("")}
      ${list.filter((e) => !e.allDay).map(evBtn).join("")}
    </div>`);
  }
  const dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="dow">${d}</div>`).join("");

  // list view (also the phone view)
  const agenda = Object.keys(byDate).sort().map((iso) => {
    const list = byDate[iso];
    const notes = list.filter((e) => e.allDay).map((n) => n.title).join(" · ");
    return `<div class="agenda-day ${iso === today ? "is-today" : ""}"><h3>${esc(dayLabel(iso))}${iso === today ? ` <span class="chip" style="--c:var(--sky)">Today</span>` : ""}${notes ? ` <span class="ev note">${esc(notes)}</span>` : ""}</h3>
      ${list.filter((e) => !e.allDay).map((e) => `<button class="ev ${e.special ? "special" : ""} ${dim(e) ? "dim" : ""}" style="--c:${catColor(e.activityKey)}" data-ev="${e.id}">
        <b>${fmtTime(e.time)}</b><span>${e.special ? "✨ " : ""}${esc(e.title)}</span>${e.location ? `<span class="loc">${esc(e.location)}</span>` : ""}</button>`).join("")}
      ${isStaff ? `<button class="ghost btn-sm" data-add="${iso}">＋ Add activity</button>` : ""}</div>`;
  }).join("") || `<p class="muted">No activities this month.</p>`;

  const staffTools = isStaff ? `<section class="card no-print stack" style="margin-top:1.5rem">
    <div><span class="eyebrow">Staff tools</span><h2>Build this month's schedule</h2></div>
    <div class="row"><button class="primary" data-add="${month === today.slice(0, 7) ? today : month + "-01"}">＋ Add activity</button></div>
    <form id="copy-week" class="row">
      <span>Copy the week starting</span>
      <input type="date" name="weekStart" required style="width:auto">
      <span>onto every week of ${esc(monthLabel(month))}</span>
      <button>Copy week</button>
    </form>
    <p class="muted small">Days that already have activities are left alone. Copy a typical week first, then add special events.</p>
  </section>` : "";

  main.innerHTML = `<div class="wrap page ${S.view === "month" ? "month-view" : ""}">
    <div class="cal-top">
      <div><span class="eyebrow">Recreation calendar</span>
        <div class="month-nav">
          <a class="btn icon-btn no-print" href="#/calendar/${shiftMonth(month, -1)}" aria-label="Previous month">‹</a>
          <h1>${esc(monthLabel(month))}</h1>
          <a class="btn icon-btn no-print" href="#/calendar/${shiftMonth(month, 1)}" aria-label="Next month">›</a>
        </div></div>
      <div class="row no-print">
        ${month !== today.slice(0, 7) ? `<a class="btn" href="#/calendar">Today</a>` : ""}
        <div class="seg" role="group" aria-label="View"><button data-view="month" aria-pressed="${S.view === "month"}">Month</button><button data-view="list" aria-pressed="${S.view === "list"}">List</button></div>
        <button id="print">🖨 Print</button>
        <button class="primary" id="subscribe">📅 Add to my calendar</button>
      </div>
    </div>
    <div class="toolbar no-print">${filters}<span class="small muted">✨ = special event · tap any activity for its benefits</span></div>
    ${emptyBanner}
    ${S.view === "month" ? `<div class="month" aria-label="${esc(monthLabel(month))} calendar">${dows}${cells.join("")}</div>` : ""}
    <div class="agenda card" style="${S.view === "month" ? "display:none" : ""}">${agenda}</div>
    ${staffTools}
  </div>`;

  main.querySelectorAll("[data-ev]").forEach((b) => (b.onclick = () => showEvent(events.find((e) => e.id === b.dataset.ev), rerender)));
  main.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { S.filter = b.dataset.filter || null; renderCalendar(month); }));
  main.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { S.view = b.dataset.view; localStorage.setItem("tl-view", S.view); renderCalendar(month); }));
  main.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => eventForm({ date: b.dataset.add }, rerender)));
  $("#print").onclick = () => window.print();
  $("#subscribe").onclick = showSubscribe;
  // on phones the list view is shown; jump to today so families don't scroll past old days
  if (window.innerWidth <= 860 && month === today.slice(0, 7)) setTimeout(() => { const el = main.querySelector(".agenda-day.is-today"); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 80); }, 0);
  const cw = $("#copy-week");
  if (cw) cw.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api("/api/events/copy-week", { method: "POST", body: { weekStart: cw.elements.weekStart.value, month } });
      toast(`Added ${r.added} activities${r.skippedDays ? ` (${r.skippedDays} days already had activities)` : ""}`);
      renderCalendar(month);
    } catch (err) { toast(err.message); }
  };
}

// ---------- activity guide ----------
async function renderGuide(key) {
  const a = S.act[key];
  if (a) {
    const cat = S.lib.categories[a.category];
    const month = todayIso().slice(0, 7);
    const [m1, m2] = await Promise.all([api(`/api/events?month=${month}`), api(`/api/events?month=${shiftMonth(month, 1)}`)]);
    const next = [...m1, ...m2].filter((e) => e.activityKey === a.key && !e.allDay && (e.date > todayIso() || (e.date === todayIso() && toMin(e.time) + 45 > nowMin()))).slice(0, 5);
    main.innerHTML = `<div class="wrap page">
      <p><a href="#/guide">← All activities</a></p>
      <section class="detail-hero" style="--c:${cat.color}">
        <div class="icon" aria-hidden="true">${a.icon}</div>
        <span class="chip" style="--c:rgba(255,255,255,.22)">${esc(cat.label)}</span>
        <h1>${esc(a.name)}</h1>
        <p>${esc(a.summary)}</p>
      </section>
      <div class="detail">
        <div class="stack">
          <section class="card"><h2>What happens</h2><p style="margin:0">${esc(a.whatHappens)}</p></section>
          <section class="card"><h2>Why it matters</h2><ul class="benefits" style="--c:${cat.color}">${a.benefits.map((b) => `<li>${esc(b)}</li>`).join("")}</ul></section>
          <section class="card"><h2>The research</h2><p class="muted small">Peer-reviewed reviews and public health sources behind these benefits. Where evidence is still limited, we say so.</p>${sourcesHtml(a)}</section>
        </div>
        <aside class="stack">
          <section class="card"><h3>Coming up</h3>${next.length ? `<ul class="today-list">${next.map((e) => `<li><button class="today-row" data-ev="${e.id}" style="--c:${cat.color}"><span class="time">${esc(dayLabel(e.date, { month: "short", day: "numeric" }))}</span><span class="title">${fmtTime(e.time)}<br><span class="small muted">${esc(e.title)}</span></span><span class="dot"></span></button></li>`).join("")}</ul>` : `<p class="muted small">Not on the calendar in the next few weeks.</p>`}</section>
          <section class="tip">💬 <strong>For families:</strong> ${esc(a.familyTip)}</section>
        </aside>
      </div></div>`;
    main.querySelectorAll("[data-ev]").forEach((b) => (b.onclick = () => showEvent(next.find((e) => e.id === b.dataset.ev))));
    return;
  }
  const groups = Object.entries(S.lib.categories).map(([ck, c]) => {
    const list = S.lib.activities.filter((x) => x.category === ck);
    if (!list.length) return "";
    return `<section class="cat-section" style="--c:${c.color}"><h2>${esc(c.label)}</h2>
      <div class="guide-grid">${list.map((x) => `<a class="guide-card" style="--c:${c.color}" href="#/guide/${x.key}">
        <div class="icon" aria-hidden="true">${x.icon}</div><h3>${esc(x.name)}</h3><p>${esc(x.summary)}</p>
        <span class="more">${x.sources.length} research source${x.sources.length === 1 ? "" : "s"} →</span></a>`).join("")}</div></section>`;
  }).join("");
  main.innerHTML = `<div class="wrap page">
    <div class="section-head"><div><span class="eyebrow">Activity Guide</span><h1>Why our activities matter</h1></div>
      <p class="muted">Every recreation program at Three Links has a purpose. See what each one looks like, how it supports residents' wellbeing, and the research behind it.</p></div>
    ${groups}</div>`;
}

// ---------- login ----------
function renderLogin(next) {
  main.innerHTML = `<div class="wrap page"><section class="card" style="max-width:460px;margin:1rem auto">
    <div style="text-align:center"><img src="/brand/rings.png" alt="" width="90"><h1 style="margin-top:.5rem">Sign in</h1>
    <p class="muted">For Three Links recreation staff and volunteers. Families don't need to sign in.</p></div>
    <form id="login">
      <div class="field"><label for="pin">Passcode</label><input id="pin" type="password" autocomplete="current-password" required></div>
      <button class="primary" style="width:100%">Sign in</button>
    </form></section></div>`;
  $("#pin").focus();
  $("#login").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api("/api/login", { method: "POST", body: { pin: $("#pin").value } });
      setAuth(r);
      toast(`Signed in as ${r.role}`);
      location.hash = next ? `#/${next}` : r.role === "volunteer" ? "#/log" : "#/calendar";
    } catch (err) { toast(err.message); }
  };
}

// ---------- volunteer log ----------
const MOODS = ["😢", "🙁", "😐", "🙂", "😄"];
const LOG_TYPES = ["Social visit", "Activity assist", "Outing / bus trip", "Event support", "Other"];
const hrs = (min) => (min / 60).toFixed(1).replace(/\.0$/, "");

function moodPicker(name) {
  return `<div class="mood" role="radiogroup">${MOODS.map((m, i) => `
    <input type="radio" id="${name}${i + 1}" name="${name}" value="${i + 1}">
    <label for="${name}${i + 1}" title="${i + 1} of 5">${m}</label>`).join("")}</div>`;
}

async function renderLog() {
  if (!["volunteer", "staff"].includes(role())) {
    main.innerHTML = `<div class="wrap page"><section class="card" style="max-width:600px;margin:1rem auto;text-align:center">
      <div style="font-size:2.5rem">📓</div><span class="eyebrow">For volunteers</span><h1>Volunteer Log</h1>
      <p>Log your visits and activity hours here instead of the paper binder. Sign in with the volunteer passcode from the recreation office.</p>
      <div class="row" style="justify-content:center"><a class="btn btn-primary" href="#/login/log">Sign in</a><a class="btn" href="${esc(S.info.volunteerUrl)}" target="_blank" rel="noopener">Not a volunteer yet? Apply ↗</a></div></section></div>`;
    return;
  }
  const logs = await api("/api/logs");
  const me = localStorage.getItem("tl-volunteer") || "";
  const names = [...new Set(logs.map((l) => l.volunteer))].sort((a, b) => a.localeCompare(b));
  const filterName = sessionStorage.getItem("tl-log-filter") ?? (names.includes(me) ? me : "");
  const shown = filterName ? logs.filter((l) => l.volunteer === filterName) : logs;
  const thisMonth = todayIso().slice(0, 7);
  const total = shown.reduce((s, l) => s + l.minutes, 0);
  const monthMin = shown.filter((l) => l.date.startsWith(thisMonth)).reduce((s, l) => s + l.minutes, 0);
  const withMood = shown.filter((l) => l.moodBefore && l.moodAfter);
  const lift = withMood.length ? withMood.filter((l) => l.moodAfter > l.moodBefore).length / withMood.length : null;
  const followUps = logs.filter((l) => l.followUp && !l.followUpDone);
  const isStaff = role() === "staff";
  const byVol = names.map((n) => {
    const ls = logs.filter((l) => l.volunteer === n);
    return { n, count: ls.length, min: ls.reduce((s, l) => s + l.minutes, 0), last: ls[0]?.date };
  }).sort((a, b) => b.min - a.min);
  const PAGE = 25;
  const visible = shown.slice(0, S.logLimit || PAGE);

  main.innerHTML = `<div class="wrap page stack">
    <div class="section-head" style="margin:0"><div><span class="eyebrow">For volunteers</span><h1>Volunteer Log</h1><p class="muted" style="margin:0">Replaces the paper binder. Every entry is saved, searchable and exportable.</p></div>
      <div class="row no-print">
        <a class="btn" href="/api/logs.csv?token=${encodeURIComponent(S.auth.token)}">⬇ Export CSV</a>
        ${filterName ? `<a class="btn btn-primary" href="#/report/${encodeURIComponent(filterName)}">📄 Hours report</a>` : ""}
      </div></div>
    <div class="log-layout">
      <section class="card">
        <h2 id="form-title">New entry</h2>
        <div class="notice" style="margin-bottom:1rem">🔒 <strong>Privacy:</strong> use the resident's <em>initials or room number only</em>, and don't record diagnoses or medical details. Report anything clinical (falls, pain, distress) to the nurse <em>in person</em> right away, then flag it below.</div>
        <form id="log-form">
          <input type="hidden" name="entryId">
          <div class="form-grid">
            <div class="field"><label for="l-vol">Your name</label><input id="l-vol" name="volunteer" required maxlength="80" value="${esc(me)}" list="vol-names"><datalist id="vol-names">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist></div>
            <div class="field"><label for="l-date">Date</label><input id="l-date" type="date" name="date" required value="${todayIso()}"></div>
          </div>
          <div class="form-grid">
            <div class="field"><label for="l-type">Type</label><select id="l-type" name="type">${LOG_TYPES.map((t) => `<option>${t}</option>`).join("")}</select></div>
            <div class="field"><label for="l-act">Activity <span class="hint">(optional)</span></label><select id="l-act" name="activityKey"><option value="">—</option>${S.lib.activities.map((a) => `<option value="${a.key}">${a.icon} ${esc(a.name)}</option>`).join("")}</select></div>
          </div>
          <div class="form-grid">
            <div class="field"><label for="l-res">Resident <span class="hint">(initials / room)</span></label><input id="l-res" name="resident" maxlength="20" placeholder="e.g. M.T. / Rm 214"></div>
            <div class="field"><label for="l-min">Minutes</label><input id="l-min" type="number" name="minutes" min="5" max="720" step="5" required value="30"></div>
          </div>
          <div class="form-grid">
            <div class="field"><label>Mood before</label>${moodPicker("moodBefore")}</div>
            <div class="field"><label>Mood after</label>${moodPicker("moodAfter")}</div>
          </div>
          <p class="hint" style="margin-top:-.5rem">Your impression of how the resident seemed (optional).</p>
          <div class="field"><label for="l-notes">What did you do or talk about?</label><textarea id="l-notes" name="notes" maxlength="2000" placeholder="e.g. Looked at photos of their garden and played two rounds of cards. They loved talking about their time as a teacher."></textarea></div>
          <div class="field"><label class="check"><input type="checkbox" name="followUp"> Flag for recreation staff follow-up</label>
            <input name="followUpNote" maxlength="500" placeholder="What should staff know?" style="margin-top:.5rem"></div>
          <div class="row"><button class="primary" id="log-submit">Save entry</button><button type="button" id="log-cancel" hidden>Cancel edit</button></div>
        </form>
      </section>

      <div class="stack" style="margin-top:0">
        <section class="card stack">
          <div class="row spread"><h2 style="margin:0">${filterName ? esc(filterName) : "All volunteers"}</h2>
            <select id="who" style="width:auto"><option value="">All volunteers</option>${names.map((n) => `<option ${n === filterName ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
          <div class="stats">
            <div class="stat"><div class="n">${hrs(total)}</div><div class="l">total hours</div></div>
            <div class="stat"><div class="n">${hrs(monthMin)}</div><div class="l">hours this month</div></div>
            <div class="stat"><div class="n">${shown.length}</div><div class="l">entries</div></div>
            <div class="stat"><div class="n">${lift === null ? "–" : Math.round(lift * 100) + "%"}</div><div class="l">visits where mood improved</div></div>
          </div>
        </section>

        ${followUps.length ? `<section class="card"><h2>⚑ Needs follow-up (${followUps.length})</h2>
          ${followUps.map((l) => `<div class="log-item"><div class="log-meta">${esc(dayLabel(l.date, { month: "short", day: "numeric" }))} · ${esc(l.volunteer)}${l.resident ? ` · ${esc(l.resident)}` : ""}</div>
            <div>${esc(l.followUpNote || l.notes || "(no note)")}</div>
            ${isStaff ? `<button class="btn-sm" data-done="${l.id}" style="margin-top:.4rem">Mark handled</button>` : ""}</div>`).join("")}</section>` : ""}

        ${!filterName && byVol.length ? `<section class="card"><h2>Hours by volunteer</h2><div class="table-wrap"><table><thead><tr><th>Volunteer</th><th>Entries</th><th>Hours</th><th>Last visit</th></tr></thead>
          <tbody>${byVol.map((v) => `<tr><td><a href="#/report/${encodeURIComponent(v.n)}">${esc(v.n)}</a></td><td>${v.count}</td><td>${hrs(v.min)}</td><td>${v.last ? esc(dayLabel(v.last, { month: "short", day: "numeric" })) : ""}</td></tr>`).join("")}</tbody></table></div></section>` : ""}

        <section class="card"><h2>Entries</h2>
          ${visible.length ? visible.map((l) => `<div class="log-item">
            <div class="row spread"><div class="log-meta"><strong style="color:var(--ink)">${esc(dayLabel(l.date, { weekday: "short", month: "short", day: "numeric" }))}</strong> · ${esc(l.type)} · ${l.minutes} min${l.activityKey && S.act[l.activityKey] ? ` · ${S.act[l.activityKey].icon} ${esc(S.act[l.activityKey].name)}` : ""}</div>
              <div class="row no-print" style="gap:.2rem"><button class="ghost btn-sm" data-edit="${l.id}">Edit</button><button class="ghost btn-sm danger" data-del="${l.id}">Delete</button></div></div>
            <div class="log-meta">${esc(l.volunteer)}${l.resident ? ` with ${esc(l.resident)}` : ""}${l.moodBefore && l.moodAfter ? ` · mood ${MOODS[l.moodBefore - 1]} → ${MOODS[l.moodAfter - 1]}` : ""}</div>
            ${l.notes ? `<p style="margin:.35rem 0 0;white-space:pre-wrap">${esc(l.notes)}</p>` : ""}
            ${l.followUp ? `<div class="flag ${l.followUpDone ? "done" : ""}">${l.followUpDone ? "✓ Follow-up handled" : "⚑ Flagged for follow-up"}${l.followUpNote ? `: ${esc(l.followUpNote)}` : ""}</div>` : ""}
          </div>`).join("") : `<p class="muted">No entries yet. Your first one will show up here.</p>`}
          ${shown.length > visible.length ? `<button id="more" style="margin-top:1rem">Show more (${shown.length - visible.length} older)</button>` : ""}
        </section>
      </div>
    </div></div>`;

  const form = $("#log-form");
  const f = form.elements;
  $("#who").onchange = (e) => { sessionStorage.setItem("tl-log-filter", e.target.value); S.logLimit = 0; renderLog(); };
  $("#more")?.addEventListener("click", () => { S.logLimit = (S.logLimit || PAGE) + PAGE; renderLog(); });
  main.querySelectorAll("[data-done]").forEach((b) => (b.onclick = async () => {
    await api(`/api/logs/${b.dataset.done}`, { method: "PATCH", body: { followUpDone: true } });
    toast("Marked handled"); renderLog();
  }));
  main.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Delete this log entry? This can't be undone.")) return;
    await api(`/api/logs/${b.dataset.del}`, { method: "DELETE" });
    toast("Deleted"); renderLog();
  }));
  main.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => {
    const l = logs.find((x) => x.id === b.dataset.edit);
    f.entryId.value = l.id;
    for (const k of ["volunteer", "date", "type", "activityKey", "resident", "minutes", "notes", "followUpNote"]) f[k].value = l[k] ?? "";
    f.followUp.checked = l.followUp;
    for (const k of ["moodBefore", "moodAfter"]) form.querySelectorAll(`[name=${k}]`).forEach((r) => (r.checked = Number(r.value) === l[k]));
    $("#form-title").textContent = "Edit entry";
    $("#log-submit").textContent = "Save changes";
    $("#log-cancel").hidden = false;
    form.scrollIntoView({ behavior: "smooth" });
  }));
  $("#log-cancel").onclick = () => renderLog();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    body.followUp = f.followUp.checked;
    const id = body.entryId; delete body.entryId;
    try {
      await api(id ? `/api/logs/${id}` : "/api/logs", { method: id ? "PUT" : "POST", body });
      localStorage.setItem("tl-volunteer", body.volunteer.trim());
      if (!sessionStorage.getItem("tl-log-filter")) sessionStorage.setItem("tl-log-filter", body.volunteer.trim());
      toast(id ? "Entry updated" : "Entry saved. Thank you! 💙");
      renderLog();
    } catch (err) { toast(err.message); }
  };
}

// Printable hours summary for one volunteer (no resident details or notes, so it can be shared).
async function renderReport(name) {
  if (!["volunteer", "staff"].includes(role())) { location.hash = "#/login/log"; return; }
  const logs = (await api("/api/logs")).filter((l) => l.volunteer === name).sort((a, b) => a.date.localeCompare(b.date));
  const total = logs.reduce((s, l) => s + l.minutes, 0);
  const sumBy = (fn) => Object.entries(logs.reduce((m, l) => ((m[fn(l)] = (m[fn(l)] || 0) + l.minutes), m), {})).sort((a, b) => b[1] - a[1]);
  const byType = sumBy((l) => l.type);
  const byAct = sumBy((l) => (S.act[l.activityKey]?.name || "General / not specified"));
  const byMonth = sumBy((l) => l.date.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]));
  const range = logs.length ? `${dayLabel(logs[0].date, { month: "long", day: "numeric", year: "numeric" })} – ${dayLabel(logs[logs.length - 1].date, { month: "long", day: "numeric", year: "numeric" })}` : "";
  const table = (rows, label) => `<table><thead><tr><th>${label}</th><th>Hours</th></tr></thead><tbody>${rows.map(([k, m]) => `<tr><td>${esc(k)}</td><td>${hrs(m)}</td></tr>`).join("")}</tbody></table>`;
  main.innerHTML = `<div class="wrap page stack">
    <div class="row spread no-print"><a href="#/log">← Back to log</a><button class="primary" onclick="window.print()">🖨 Print / Save as PDF</button></div>
    <section class="card stack">
      <div class="row spread"><div><span class="eyebrow">Recreation Department</span><h1>Volunteer Hours Summary</h1><p class="muted" style="margin:0">Three Links Care Centre · 2934 E 22nd Avenue, Vancouver, BC</p></div><img src="/brand/logo.png" alt="Three Links Care Society" style="width:190px"></div>
      <div class="stats">
        <div class="stat"><div class="n" style="font-size:1.4rem">${esc(name)}</div><div class="l">volunteer</div></div>
        <div class="stat"><div class="n">${hrs(total)}</div><div class="l">total hours</div></div>
        <div class="stat"><div class="n">${logs.length}</div><div class="l">sessions</div></div>
      </div>
      <p><strong>Period:</strong> ${esc(range)}</p>
      <div style="display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">
        <div><h3>By role</h3>${table(byType, "Type")}</div>
        <div><h3>By activity</h3>${table(byAct, "Activity")}</div>
        <div><h3>By month</h3>${table(byMonth.map(([k, m]) => [monthLabel(k), m]), "Month")}</div>
      </div>
      <div><h3>Session log</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Activity</th><th>Minutes</th></tr></thead><tbody>
        ${logs.map((l) => `<tr><td>${esc(l.date)}</td><td>${esc(l.type)}</td><td>${esc(S.act[l.activityKey]?.name || "")}</td><td>${l.minutes}</td></tr>`).join("")}</tbody></table></div></div>
      <p class="small muted">Resident details and visit notes are left out of this summary to protect resident privacy.</p>
      <p style="margin-top:2rem">Verified by (Recreation staff): ______________________________ &nbsp; Date: ______________</p>
    </section></div>`;
}

// ---------- chat assistant ----------
const Chat = (() => {
  const launcher = $("#chat-launcher"), panel = $("#chat-panel"), log = $("#chat-log"), form = $("#chat-form"), input = $("#chat-input");
  let history = JSON.parse(sessionStorage.getItem("tl-chat") || "[]");
  let busy = false;
  const save = () => sessionStorage.setItem("tl-chat", JSON.stringify(history.slice(-30)));
  const scroll = () => (log.scrollTop = log.scrollHeight);

  function addMsg(role, text, suggestions = []) {
    const div = document.createElement("div");
    div.className = `msg ${role === "user" ? "user" : "bot"}`;
    div.innerHTML = role === "user" ? `<p>${esc(text)}</p>` : md(text);
    log.querySelectorAll(".chips").forEach((c) => c.remove());
    log.appendChild(div);
    if (suggestions.length) {
      const chips = document.createElement("div");
      chips.className = "chips";
      for (const s of suggestions) {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = s; b.onclick = () => send(s);
        chips.appendChild(b);
      }
      log.appendChild(chips);
    }
    scroll();
  }

  const WELCOME = "Hi there! 👋 I'm the Three Links recreation assistant. Ask me what's happening today, when an activity runs, or why it's good for residents.";
  const STARTERS = ["What's on today?", "Upcoming special events", "Why are chair exercises helpful?", "How can I volunteer?"];

  function renderAll() {
    log.innerHTML = "";
    addMsg("bot", WELCOME, history.length ? [] : STARTERS);
    for (const h of history) addMsg(h.role, h.text);
    if (history.length) addMsg("bot", "Anything else I can help with?", STARTERS.slice(0, 2));
  }

  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    addMsg("user", text);
    const typing = document.createElement("div");
    typing.className = "msg bot";
    typing.innerHTML = `<span class="typing" aria-label="Typing"><span></span><span></span><span></span></span>`;
    log.appendChild(typing); scroll();
    try {
      const [r] = await Promise.all([api("/api/chat", { method: "POST", body: { message: text, history } }), new Promise((res) => setTimeout(res, 450))]);
      typing.remove();
      addMsg("bot", r.reply, r.suggestions || []);
      history.push({ role: "user", text }, { role: "assistant", text: r.reply });
      save();
    } catch (err) {
      typing.remove();
      addMsg("bot", `Sorry, I couldn't answer that just now. ${err.message}`);
    }
    busy = false;
    input.focus();
  }

  function open() {
    if (!log.children.length) renderAll();
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    document.body.style.overflow = window.innerWidth <= 860 ? "hidden" : "";
    setTimeout(() => input.focus(), 50);
    scroll();
  }
  function close() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    launcher.focus();
  }

  launcher.onclick = open;
  $("#chat-close").onclick = close;
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  form.onsubmit = (e) => { e.preventDefault(); const v = input.value; input.value = ""; send(v); };
  // links inside answers navigate the app; on phones, close the chat so the page is visible
  log.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#/"]'); if (a && window.innerWidth <= 860) close(); });
  return { open, close, send };
})();

// ---------- boot ----------
(async function boot() {
  renderAuth();
  try {
    [S.lib, S.info] = await Promise.all([api("/api/activities"), api("/api/info")]);
    S.act = Object.fromEntries(S.lib.activities.map((a) => [a.key, a]));
    if (S.info.demo) $("#demo-note").textContent = "Preview with sample schedule and volunteer data";
    if (S.auth) { const { role: r } = await api("/api/me"); if (!r) setAuth(null); }
  } catch (err) {
    main.innerHTML = `<div class="wrap page"><div class="card"><h2>Couldn't load the app</h2><p>${esc(err.message)}</p></div></div>`;
    return;
  }
  route();
  if (/[?&]chat=1/.test(location.search)) Chat.open();
})();
