# CaseWatch PH — Prototype v0.7

A local case and deadline notebook for a solo lawyer in the Philippines. It tracks cases, deadlines, hearings, court notices, receipts, documents, and reminders. It runs fully in your browser. No install, no server, no internet connection, no account.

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

## The workflow (v0.7)

Seven sections, in the order a working lawyer uses them.

- **Today** — four panels: today's items (overdue confirmed deadlines, due today, hearings), the next 7 days, **Needs your confirmation**, and **New notices**. Panels with nothing to show are left out; when nothing needs you, Today shows one short line. On a phone the order is Today, Needs your confirmation, Next 7 days, New notices. Each item appears once. New notices open a small Actions menu. The top bar shows the date, "Rules: UNVERIFIED", and the last backup (not on Settings).
- **Cases** — the header shows the next hearing and the next deadline; **Case details** (court · docket, parties, client contact, other side, summary) is folded. Panels: Deadlines, Hearings & meetings, Notices (visible **Create deadline**; other actions in Actions), Receipts. An empty panel is one header line with **Add**. The client update draft and filing checklist are folded under "More tools". History is folded (append-only).
- **Calendar** — opens on a plain **Next 14 days** agenda: day by day, time first, case, place, and one overlap strip. Month view is one click away; month chips show the title only (solid = confirmed, dashed = UNVERIFIED). On a phone, days show a dot and the day list opens below. Actions holds **Add deadline** and **Download .ics**. Reminders for the next 14 days and the digest draft are at the bottom.
- **Deadlines** — filters All / Needs you / Confirmed / No date yet. A deadline needs a due date, a source, and your tick in the confirm dialog to become **CONFIRMED**. Editing the date or source resets it to **UNVERIFIED**. No-date items stay out of the calendar, reminders, and `.ics`. No court rule is loaded, so the app says so and computes nothing.
- **Notices** — notices are entered by hand. Quoted text is data only, never followed as instructions. **Create deadline** and **Add to calendar** carry over the case, date received, and source. Below them is the **Receipts** card (receipt only; period start stays UNVERIFIED).
- **Documents** — preview `.txt` and `.md` files (max 200 KB, chosen by you). Extracts dates, party lines, and possible deadline wording with the page number from `--- Page N ---` markers. The first five findings show at once; the rest sit under "Show all". Only the findings and the first 4,000 characters are saved.
- **Backup & settings** — backup and data first, full width (export/import JSON, **Delete starter data**, clear) with one backup status. Below it: folded **Rule tools (UNVERIFIED)**, folded **Court links**, and **About and privacy**.

## First run

If the notebook is empty, the app asks: **Start with an empty notebook** or **Explore with starter data**. Nothing is saved until you choose. Starter records can be removed at any time with **Delete** in the starter banner or with **Delete starter data** (Backup & settings > More data actions); your own records stay.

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

Prototype v0.7 — the rest of the v0.5 audit: Welcome hides the nav and backup chip; Today hides empty panels and puts Needs your confirmation second on phones; the starter banner has an inline Delete; case panels collapse to one line when empty; receipt Note columns appear only when a note exists; findings show five at a time; month chips show titles only; dialog labels drop "(optional)"; the receipt notice picker lists only the current case; the import dialog shows a compact summary; Settings has one backup status and folded Rule tools and Court links; phone nav is one scroll row with visible count badges. Pending: verified Philippine court rules, Gmail reading (with approval), email sending (with approval).

---

🤖 Built with [Freebuff](https://freebuff.com)
