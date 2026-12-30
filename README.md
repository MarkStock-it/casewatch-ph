# CaseWatch PH — Prototype v0.1

A local workflow app for a solo lawyer in the Philippines. It tracks matters, deadlines, hearings, court notices, service, documents, and reminders. It runs fully in your browser. No install, no server, no internet connection, no account.

**All data in this prototype is FAKE SAMPLE DATA. Court-rule data is UNVERIFIED.**

## Run it locally

**Option A — launchers.**
- Windows: double-click `Start-CaseWatch.bat`
- Mac: double-click `Start-CaseWatch.command`
- Linux: run `./start-casewatch.sh`

The launcher opens `CaseWatch-PH.html` if it exists. Otherwise it opens `index.html`.

**Option B — open the app directly.** Double-click `index.html`. If your browser blocks local files, open a terminal in this folder and run:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html`. On Windows try `py -m http.server 8000`.

**Optional — single-file build.** Run this to create `CaseWatch-PH.html` (one file with inline CSS and JS) from the source:

```
python3 build-local.py
```

## What it does

- **Dashboard:** deadlines due soon, today and this week, cases that need action, new court notices.
- **Matters:** court or body, case number, parties, summary, append-only history, client update draft, filing checklist.
- **Calendar:** hearings, client meetings, tasks, internal deadlines, and dated deadlines. Overlap warning for timed items. Month view with day details.
- **Deadlines:** each deadline shows its source and status. A deadline needs a due date, a source, and your tick in the confirm dialog to become **CONFIRMED**. Editing the date or source resets it to **UNVERIFIED**. No-date items stay out of the calendar, reminders, and `.ics` file.
- **Deadline checker:** SAMPLE rules cannot compute dates. Add your own rule (name, days, source) to get a **DRAFT PREVIEW**. Any deadline created from it stays **UNVERIFIED** until you confirm it.
- **Court notices:** enter notices by hand. Quoted notice text is displayed as data only, never followed as instructions.
- **Service log:** how and when a notice reached you. Receipt only; it does not compute period starts.
- **Documents:** preview `.txt` and `.md` files (max 200 KB, chosen by you). Extracts dates, party lines, and possible deadline wording with the page number from `--- Page N ---` markers. Without markers the page shows as "page unknown". Only the findings and the first 4,000 characters are saved.
- **Reminders:** in-app schedule for the next 14 days, a daily email digest **preview** (DRAFT — NOT SENT), and a calendar file (`.ics`) download with alerts for confirmed items. UNVERIFIED items are marked in the `.ics` file and get no alerts.
- **Court links:** empty until you add and check official pages yourself.
- **Settings and backup:** digest recipient and time (preview only), JSON backup export and import with typed `REPLACE` confirmation, reset to sample data, clear all data.

## Important limits

- **Rule data is UNVERIFIED.** Web research was unavailable during the build. No court periods, effectivity dates, or citations are loaded. Verify rules from official sources before relying on any date.
- Gmail reading and email sending are not connected. The digest is a preview only.
- Calendar alerts come from the `.ics` file after you import it into your calendar app. In-app reminders show only while the page is open.
- Data is stored in this browser profile only (browser local storage). There is no login and no encryption in this prototype. Anyone who uses this computer and browser profile can open the app.
- Clearing browser data removes the records. Export a JSON backup first.
- Backups are unencrypted JSON files. Store them safely.
- The app makes no network requests and loads no external fonts or scripts.
- This is not legal advice. Every deadline needs lawyer confirmation.

## Repository layout

| Path | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `fonts.css`, `js/util.js`, `js/store.js`, `js/app.js` | App source files. No dependencies. Open `index.html` to run. |
| `fonts/`, `build-fonts.py` | Embedded typefaces (Instrument Serif and Instrument Sans, SIL Open Font License 1.1) plus the script that rebuilds `fonts.css` with base64 data URIs, so the app works offline from disk. |
| `build-local.py` | Builds the single-file `CaseWatch-PH.html` from the source. |
| `CaseWatch-PH.html` | Optional single-file build (inline CSS, JS, and fonts). |
| `docs/screenshots/` | Reference screenshots of the dashboard and calendar. |
| `Start-CaseWatch.bat`, `Start-CaseWatch.command`, `start-casewatch.sh` | Launchers for Windows, macOS, Linux. |
| `HOW-TO-RUN.txt` | Short local instructions. |
| `tests/fixtures/` | Small text files used to test document import. |

## Status

Prototype v0.1 — UI/UX review copy with sample data. Pending: verified Philippine court rules, Gmail reading (with approval), email sending (with approval).

---

🤖 Built with [Freebuff](https://freebuff.com)
