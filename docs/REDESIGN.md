# CaseWatch PH v1.0 redesign

Direction: **Less information on screen. More clarity. Fewer, better interactions.**

CaseWatch PH is a single-user notebook for a Philippine lawyer. It runs as one local file. It has no accounts, no network calls, and no dependencies. v1.0 keeps every v0.7 feature and every legal safeguard. It changes how the app looks, how it is organized, and how work gets done.

## What changed

### A calmer visual system

- Flat navy sidebar (224 px) with a warm paper canvas. Navy, ivory, and gold keep the identity.
- One page title inside the view. The top bar now holds only the search trigger (`Ctrl K`), the date, the rules status, and backup status.
- Routine functions sit on simple ledger rows and dividers. They are not wrapped in cards.
- Status badges use sentence case: `Confirmed` in green, `Unverified` in dashed gold.
- Motion is limited to menus, dialogs, toasts, and disclosures. A reduced-motion setting turns it off.

### Fewer steps for daily work

- **Today** is one work queue: `Due and scheduled` and `Next 7 days`. The side column shows `Needs confirmation` and `New notices`. On small screens the order is Today, Needs, Next, Notices.
- **Notices** use native disclosure rows, so the list stays short until a notice is opened.
- **Cases, deadlines, receipts, and calendar** use flat ledger rows with one clear next step per row.
- **Secondary actions** sit in one menu per row or page. The menu works with a mouse and the keyboard (arrow keys, Home, End, Escape).
- **Search and jump** (`Ctrl K` or the top bar trigger) finds cases, deadlines, notices, and common actions. Enter opens the item and moves focus to the new page title.

### Deadlines stay guarded

- Every deadline shows its source and needs the lawyer to confirm it.
- The Confirm dialog asks for the source and date and requires a checkbox before the lawyer can confirm.
- Editing the date or the source (document, page, or rule) resets a confirmed deadline to Unverified.
- No court rule is loaded or calculated by the app. The top bar always shows `Rules: UNVERIFIED`.

### Keys and focus

- Dialogs and menus close at once and return focus to the control that opened them. After a save that changes the page, focus moves to the page title.
- The command palette opens with focus in the search field. Escape closes it and returns focus to the trigger.

## Research and review notes

Six review passes checked the v0.7 interface against the brief: information hierarchy, the daily work queue, legal safeguards, pointer and keyboard use, the phone layout, and wording density. The recurring findings were:

- The old Today view repeated the same deadline in more than one place and spent screen space on boxes. One queue with a short side column fixed this.
- Notices and secondary actions took too much room in the open state. Disclosures and row menus keep the default view quiet.
- Safeguards were easy to bypass when the source fields stayed silent. Showing the source on every row and resetting confirmation on any source change made them visible.
- Small screens needed a single column with a fixed order of work, not a squeezed desktop grid.

## How the work was checked

- `node --check` passed on `js/app.js`, `js/store.js`, and `js/util.js`. `python3 build-local.py` built `CaseWatch-PH.html`.
- Browser checks at 1280 x 900 covered: welcome screen, Today, Cases, case detail, Calendar agenda and month, Deadlines, Notices, Documents, and Backup and settings. Each screen had no console errors.
- Add deadline was checked: Cancel returns focus to the trigger; Save adds an Unverified row and moves focus to the page title. Delete deadline was checked. The Confirm dialog was checked: it blocks without the checkbox and confirms when the box is ticked.
- Palette filtering, Enter navigation, and Escape were checked. Actions menus were checked with pointer and keyboard.
- Phone checks at 390 x 844 covered Today, Deadlines, Confirm dialog, Add deadline dialog, the command palette, the row actions menu, and navigation. No screen overflowed sideways.

Not checked: real screen readers, browsers other than the preview Chromium, and live printer output. The app needs no server and makes no network requests.

## Files

- `styles.css` - v1.0 design system and responsive rules.
- `js/app.js` - page rendering, dialogs, menus, palette, and focus handling.
- `js/util.js` - icons and clipboard helper.
- `index.html` - page shell and v1.0 markers.
- `CaseWatch-PH.html` - single-file build from `python3 build-local.py`.
- `docs/screenshots/` - reference screenshots at desktop and phone widths.
