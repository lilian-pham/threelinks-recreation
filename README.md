# Three Links Recreation

A small web app for the ThreeLinks Care Centre recreation program, with three parts:

1. **Activity calendar** for families, staff, and volunteers. It replaces copying the paper calendar by hand, works on phones, and families can subscribe to it in Google Calendar or on an iPhone.
2. **Activity Guide** that explains every program (Chair Exercises, Sensory Station, Bingo, and so on): what happens, why it helps, and links to the research behind it (mostly Cochrane systematic reviews).
3. **Volunteer Log** that replaces the paper binder: log visits, track hours, flag concerns for staff, export to CSV, and print an hours summary.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. Run `npm install` once (only needed for the optional Claude chat mode).

```bash
cd ThreeLinks
npm start            # or: node server.js
```

Open http://localhost:3000.

On first run the app creates `data/db.json` and fills it with **sample demo data**: a made-up schedule for November 2026 – January 2027 (with holiday events and bus trips), five fictional volunteers' logs, plus the real January 2025 Whiting calendar. The footer says "Preview with sample schedule and volunteer data" while the demo data is in use.

- `npm run demo` resets everything back to the fresh demo data.
- To start real use, stop the server, delete `data/db.json`, remove the demo lines in `server.js` → `loadDb()`, and start again.

All data lives in `data/db.json`, so back it up.

### Chat assistant ("Ask us anything", bottom-left)

- **Built-in mode (default):** answers from the calendar, Activity Guide and the centre's public contact info. Works offline, costs nothing, and never makes up facts. Health questions are sent to the Charge Nurse (ext. 658) or 911.
- **Claude mode (optional):** set an Anthropic API key and it answers free-form questions using the same information:
  ```bash
  ANTHROPIC_API_KEY=sk-ant-... npm start
  ```
  It uses `claude-opus-5-5` and falls back to built-in answers on any error. Each question costs a fraction of a cent; the server limits each visitor to 20 questions a minute.

### Passcodes

| Role | Default passcode | Can do |
|---|---|---|
| Family / public | (none) | View the calendar and Activity Guide |
| Volunteer | `volunteer1234` | Everything above, plus add, edit, and export volunteer logs |
| Staff | `staff1234` | Everything above, plus edit the calendar and mark follow-ups handled |

**Change these before anyone else uses the app:**

```bash
STAFF_PIN="something-long" VOLUNTEER_PIN="something-else" npm start
```

## Monthly workflow for staff

1. Sign in as staff and go to the new month with **Next ›**.
2. Under **Staff tools**, pick a typical week from a past month (for example, the week of 2025-01-05) and click **Copy week**. Every day of the new month is filled with that weekly routine.
3. Click **＋** on any day to add special events (birthday social, guest performer, outing) or holiday notes, and click any activity to edit or delete it.
4. Families who subscribed with **Add to my calendar** see the changes automatically.

The activity type on each event (picked automatically from the title, and changeable) decides which benefits and research appear for families.

## Editing the Activity Guide

All activity descriptions, benefits, and research links are in [`data/activities.json`](data/activities.json). Edit the text there and restart the server. Every research link was checked against Crossref (journal articles) or loaded directly when the app was built. Where the evidence is weak (for example, multisensory stimulation), the guide says so. Please keep it that way.

## Putting it online

On your laptop, only you can reach it. For families to use it, it needs to run on a server with a permanent disk (for `data/db.json`): the centre's IT, or a host like Render, Railway, or Fly.io with a persistent volume. Use HTTPS.

## Before real use: privacy and permission

- **Get the recreation department's (and the centre's) approval** before using the ThreeLinks name publicly or sharing the app with families.
- The volunteer log is designed **not** to hold identifiable health information. It asks for resident initials or room numbers only and tells volunteers to report anything clinical in person. Check this against ThreeLinks' privacy policy and BC's *Personal Information Protection Act* before going live. The centre may want logs kept on its own systems.
- All volunteers share one passcode, so anyone with it can see and edit every entry. That is fine for a pilot. Individual accounts would be the next step if the centre adopts it.

## Files

```
server.js              API + static file server
chat.js                Chat assistant (built-in answers + optional Claude)
data/facility.json     Centre contact info and wording from threelinks.com
data/demo-seed.js      Made-up demo schedule and volunteer logs
data/activities.json   Activity Guide content, benefits, and research sources
data/seed.js           January 2025 calendar (used on first run only)
data/db.json           Live data: events + logs (created on first run, not committed)
public/                Front end (index.html, app.js, styles.css)
```
