# 12months: your whole year, on one page

A private, offline-first year planner. It puts your plans on a wall calendar, tracks habits with weekly targets, holds year and quarter goals and week notes, and ends the year with a review. There is no backend and no account. Everything is stored in the user's own browser.

> The product name lives in `src/lib/brand.ts` (plus `index.html` and `public/manifest.webmanifest`), so a rename takes a minute.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests: dates, streaks, layout, yearly repeats, data repair, backups, .ics in and out, quick add, to-dos, charts
npm run typecheck
npm run build        # static site in dist/
npm run preview      # serve dist/ locally
npm run icons        # re-render PWA icons + social image from public/favicon.svg
```

## Deploy

`dist/` is a static site with relative paths. Hosting config for the common platforms is already in the repo:

| Host | What's included |
| --- | --- |
| **Vercel** | `vercel.json`: build settings, security headers, long-term caching for hashed assets |
| **Netlify** | `netlify.toml` (build) and `public/_headers` (headers) |
| **Cloudflare Pages** | `public/_headers`. Build command `npm run build`, output `dist` |
| GitHub Pages / any static host | upload `dist/` (headers can't be set there; the app still works) |

Set the **`SITE_URL`** environment variable (e.g. `https://12months.app`) for production builds. It makes the social preview image URL absolute and adds a canonical link. Without it, link previews on some platforms won't show the image.

CI (`.github/workflows/ci.yml`) runs the type check, the tests and the build on every push and pull request.

### Security headers

A strict **Content-Security-Policy** applies: scripts only from the site itself, no inline scripts, no third-party connections, no framing. Alongside it are HSTS, `nosniff`, a strict referrer policy and a locked-down permissions policy. The theme-on-first-paint script was moved to `public/theme-boot.js` so no inline script is needed. The app makes **zero network requests** after loading: no analytics, no fonts from a CDN, no APIs.

## Features

12months is its own product, not a copy of the reference year board. It keeps the one good idea (the whole year on one page) and adds what that board lacks.

- **Today**: the home page. Today's habits with streaks, countdowns to what's coming, this week's focus with a mini agenda, goals in focus, this month's theme, and a "Did it happen?" list.
- **Year · Quarters** (default): four quarter sections with week cards and each quarter's goals beside its months. A week card has seven day columns; events sit on their own days, so even a different event every day never overlaps. The label shows the week's focus or first event plus "+N". Planned events are tinted, done events solid, missed events outlined, and perfect weeks are green.
- **Tracking**: every event can be marked **done** or **didn't happen** with one click (the round tick in the week panel and on Today), or through its status in the plan dialog. Yearly events are tracked separately for each year.
- **Year · Timeline**: a linear wall calendar with 12 month rows. Columns line up **by weekday** (weekends form stripes) or **by date**. Plans are drawn like ink on a paper planner: the name sits above a thin line across its days, with a dot at each end. One-day plans read as bullets, missed plans are dashed, and plans that cross into another month fade at the edge. Busy months show up to 2 or 4 plans per row, or all of them. Hidden plans become "+N" markers on the day they start, and each month can be expanded on its own. Each month row can carry a theme. Drag across days to add a plan; click a day to open its week. You can overlay any habit.
- **Quick add**: type a plan in one line, on Today or in the command palette: `Goa trip 12–16 Jan #travel`, `Dentist next Friday`, `Course from 3 Feb for 2 weeks`, `Mom's birthday 15 Apr` (birthdays repeat every year).
- **Weekly to-dos**: a short list for each week, on Today and in the week panel. Unfinished ones from earlier weeks come along in one click.
- **Week panel**: the week's focus, to-dos, a habit grid for ticking any past day, a day-by-day agenda with quick add, and notes.
- **Habits**: a weekly target (1–7 days), day or week streaks, a year of clickable dots, perfect weeks, archive and reorder.
- **Goals**: big goals with **milestones** (progress follows them), quarter goals, and one-click carry-over of unfinished goals.
- **Review**: the year in numbers and charts (plans by outcome, habits on target, days by category), finished plans still to mark, a rating and highlight for each month, the year-end questions, copy as Markdown, print, then plan next year.
- **Yearly plans**: birthdays and anniversaries repeat every year.
- **Command palette** (`Ctrl/Cmd K`): search plans, goals and habits, and run any action.
- **Calendar import**: add events from a Google, Apple or Outlook `.ics` file (Settings). Importing the same file twice adds nothing; events that repeat daily, weekly or monthly are skipped.
- **Exports**: Google or Apple Calendar (`.ics`, with yearly repeats), the year as a PNG wall calendar, print or PDF, and a JSON backup.
- **Onboarding**: a welcome page with a live preview, **Explore a sample year** (built around today's date), and restore from a backup.
- Light "paper" and dark "ink" themes; undo and redo; shortcuts (`?`); installable PWA; works offline; phone layout with a bottom tab bar; respects reduced motion; prints cleanly.

## How data is kept safe

| Layer | What it protects against |
| --- | --- |
| Every change is written to **IndexedDB** and mirrored to **localStorage**. The copy with the highest `rev` wins on load | One store failing or being cleared |
| Saves run 250 ms after a change, are flushed when the tab is hidden or closed, and retry on failure | Closing the tab mid-edit |
| `navigator.storage.persist()` | The browser evicting data when disk space runs low |
| **Restore points**: automatic every few hours and before any import, restore or reset; the newest 30 are kept | Mistakes, bad imports |
| **Undo/redo** (200 steps) | Accidental deletes |
| Tabs sync through BroadcastChannel and never write over another tab's newer data | Two tabs open at once |
| **Backup file** download and restore, plus **auto-save to a file** (Chrome and Edge) | A new device, cleared browser data |
| Every load and import goes through `normalize()`, which repairs or drops bad records one by one | Corrupt or old files |
| An **error boundary** offers a raw data download if the UI ever crashes | Bugs |
| A backup reminder appears after a week of use if no backup was made in 30 days | Forgetting |

## Code map

```
src/lib/        dates (ISO weeks, UTC day math) · habits (streaks, perfect weeks) · plans (lanes, yearly repeats)
                goals (milestone progress) · stats (chart numbers) · quickadd (one-line plans) · ics, icsImport (calendar export, import) · yearImage (PNG export) · exporters
                data (model, normalize, backup format) · storage (IndexedDB, mirror, restore points, file backup)
                demo (sample year) · brand
src/state/      store (saving, undo/redo, tab sync, toasts) · ui (view state) · actions
src/views/      Welcome · TodayView · YearView (linear calendar) · HabitsView · GoalsView · ReviewView
src/components/ Modal/Menu (focus trap, Esc) · CommandPalette · PlanDialog · WeekDrawer · SettingsDialog · HelpDialog · ErrorBoundary
public/         sw.js (offline; versioned per build) · manifest · icons · og-image · _headers · theme-boot.js
scripts/        make-icons.mjs
```

Stack: Vite, React 19, TypeScript, Immer and lucide-react icons, with the Manrope (text) and Montserrat (headings) fonts bundled into the app (no CDN). Dark is the default look; a light theme follows the system setting or can be chosen in Settings.
