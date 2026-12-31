# CaseWatch PH — Prototype v1.0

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

## The workflow (v1.0)

Seven sections in a quiet, typography-led workspace. No card for every block. Rows use plain lists, thin rules, and one contextual menu.

- **Today** — one work queue. **Due and scheduled** comes first, then **Next 7 days**. The side column holds **Needs confirmation** and **New notices**; on narrow screens, Needs confirmation moves above the 7-day list. Panels with nothing to show are left out. When nothing needs you, Today shows one short line. The top bar holds search/jump, the date, "Rules: UNVERIFIED", and backup status.
- **Cases** — a ledger of cases: title, court · docket, next hearing or deadline, and status. Open a case for two plain facts (next hearing, next deadline), folded **Case details**, then **Deadlines**, **Hearings & meetings**, **Notices**, and **Receipts**. Folded tools hold the client update draft and filing checklist. History is folded.
- **Calendar** — opens on a 14-day agenda grouped by day, with a segmented switch to Month view. A quiet strip names overlaps. Each deadline shows its source and status. Reminders for 14 days and the digest draft sit in folds at the bottom.
- **Deadlines** — filters All / Needs you / Confirmed / No date yet as a segmented control. A deadline needs a due date, a source, and your tick in the confirm dialog to become **Confirmed**. Editing the date or source resets it to Unverified. Undated or unconfirmed dates do not show urgency labels. No court rule is loaded, so the app computes nothing.
- **Notices** — notices are entered by hand and open as compact disclosures. Quoted text is data only, never followed as instructions. Inside a notice: **Create deadline**, **Add to calendar**, **Mark read**, **Open case**, and a menu for edit/delete. Below is the **Receipts** list (receipt only; period start stays unverified).
- **Documents** — preview `.txt` and `.md` files (max 200 KB, chosen by you). Extracts dates, party lines, and possible deadline wording with page/line context. The first five findings show at once; the rest sit under "Show all". Only findings and the first 4,000 characters are saved.
- **Backup & settings** — backup and data first, then folded **Rule tools (UNVERIFIED)** and **Court links**, plus **About and privacy**.

### Keyboard and menus

- **Ctrl/Cmd + K** opens Search and jump: routes, add actions, cases, deadlines, and notices. Use ↑/↓, Enter, and Esc.
- Every row menu opens with click or ArrowDown. Arrow keys move inside; Esc closes and returns focus to the trigger; an outside click closes it.
- Dialogs use native modal focus handling. Expandable rows use native `details`.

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
| `docs/screenshots/` | Reference screenshots of the v1.0 interface. |
| `docs/REDESIGN.md` | Design direction, research notes, and audit decisions for v1.0. |
| `Start-CaseWatch.bat`, `Start-CaseWatch.command`, `start-casewatch.sh` | Launchers for Windows, macOS, Linux. |
| `HOW-TO-RUN.txt` | Short local instructions. |
| `tests/fixtures/` | Small text files used to test document import. |

## Status

Prototype v1.0 — full interface redesign: a flat navy rail, typographic page headers, ledger rows instead of boxed cards, a single Today queue, expandable notices, contextual action menus with keyboard support, a Search and jump dialog, quiet confirmations and status labels, and a responsive phone layout. Existing local-only, zero-dependency, strict-CSP source and single-file build are preserved. Pending: verified Philippine court rules, Gmail reading (with approval), email sending (with approval).

---

🤖 Built with [Freebuff](https://freebuff.com)
