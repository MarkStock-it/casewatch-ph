# CaseWatch PH — Prototype v0.4

A local case and deadline notebook for a solo lawyer in the Philippines. It tracks cases, deadlines, hearings, court notices, proof of receipt, documents, and reminders. It runs fully in your browser. No install, no server, no internet connection, no account.

**Starter records are fake. Court-rule data is UNVERIFIED.** The app never computes a court deadline by itself: every deadline shows its source and needs your confirmation.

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

## The workflow (v0.4)

Seven sections, in the order a working lawyer uses them.

- **Today** — overdue confirmed deadlines first, then what is due today, then today's hearings and meetings; then the next 7 days grouped by day. Each item appears once. **Needs your confirmation** lists every deadline that is missing a date, a source, or your confirmation, and names what is missing. **New notices** have one-click **Create deadline** and **Add to calendar**. A strip lists deadlines with no date yet. The top bar shows the date, "Rules: UNVERIFIED", and the last backup.
- **Cases** — a header strip shows the next hearing, the next deadline, and court · docket. Fields include court, docket, parties, client contact, other side, and summary. Panels: Deadlines, Hearings & meetings, Notices (create a deadline or calendar entry from a notice in one click), Proof of receipt. The client update draft and filing checklist are folded under "More tools". History is append-only.
- **Calendar** — opens on a plain **Next 14 days** agenda: day by day, time first, case, place, and overlaps called out. Month view is one click away. "Add hearing / meeting" asks for the place; "Add deadline" opens the deadline form. `.ics` download.
- **Deadlines** — filters All / Needs you / Confirmed / UNVERIFIED / No date yet. A deadline needs a due date, a source, and your tick in the confirm dialog to become **CONFIRMED**. Editing the date or source resets it to **UNVERIFIED**. No-date items stay out of the calendar, reminders, and `.ics`. No court rule is loaded, so the app says so and computes nothing. The reminder schedule, `.ics` download, and digest draft are at the bottom.
- **Notices & proof** — notices are entered by hand. Quoted text is data only, never followed as instructions. **Create deadline** and **Add to calendar** carry over the case, date received, and source. Below them is the proof-of-receipt table (receipt only; period start stays UNVERIFIED).
- **Documents** — preview `.txt` and `.md` files (max 200 KB, chosen by you). Extracts dates, party lines, and possible deadline wording with the page number from `--- Page N ---` markers. Only the findings and the first 4,000 characters are saved.
- **Backup & settings** — backup and data first (export/import JSON, **Delete starter data**, reset, clear), privacy notes, **Rule tools (unverified)** (the optional rule checker and the rules list, kept out of daily work), court links you checked yourself, and digest-draft settings (preview only, never sent).

## First run

If the notebook is empty, the app asks: **Start with an empty notebook** or **Explore with starter data**. Nothing is saved until you choose. Starter records can be removed at any time with **Delete starter data** (yellow banner or Backup & settings); your own records stay.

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
| `docs/screenshots/` | Reference screenshots of the Today view and the Calendar. |
| `Start-CaseWatch.bat`, `Start-CaseWatch.command`, `start-casewatch.sh` | Launchers for Windows, macOS, Linux. |
| `HOW-TO-RUN.txt` | Short local instructions. |
| `tests/fixtures/` | Small text files used to test document import. |

## Status

Prototype v0.4 — quiet-UI pass: one Actions button per row, fewer columns and helper notes, no per-row sample labels. Pending: verified Philippine court rules, Gmail reading (with approval), email sending (with approval).

---

🤖 Built with [Freebuff](https://freebuff.com)
