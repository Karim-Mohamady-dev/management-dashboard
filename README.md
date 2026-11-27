# Command — Executive Management Dashboard

An original executive management dashboard rebuilt from scratch in React + TypeScript + Vite + Tailwind v4. Dark theme with an emerald/lime accent, bilingual (English / Arabic with full RTL), and fully interactive with demo data persisted in `localStorage`.

## Honest caveat

This is a **title-only build**: it is inspired by a Code & Chill Facebook reel titled "Management Dashboard" (the most-viewed video on the page, ~179k views). Facebook's login wall blocked watching the video itself, so only the title was visible. Everything here — layout, metrics, team, goals, activity — is our own faithful interpretation of what an executive management dashboard should be, written from scratch. It is **not** a frame-by-frame copy of the video, and no code was copied from anyone.

## Features

- **Header** — greeting, current date, EN/AR language toggle, "Demo data" badge, reset button.
- **KPI cards** — Revenue, Active users, Churn rate, Growth. Each shows a value, a delta vs the previous period (churn is inverted: down is good), and an inline SVG trend sparkline.
- **Revenue chart** — bar chart that adapts to the selected range (7 daily bars / 10 bars for 30 days / 12 weekly bars for 90 days), values formatted as currency, hover tooltips with exact values.
- **Date-range switcher (7 / 30 / 90 days)** — genuinely re-slices the underlying 270-day deterministic demo series and recomputes every KPI value and delta, plus the chart and sparklines.
- **Team performance table** — name, role, tasks done, star rating; sortable by tasks done (most/least first).
- **Recent activity feed** — deals, reports, hires, launches; an "add update" input prepends your own note to the feed (Enter works too).
- **Company goals** — 4 quarterly goals with progress bars and target values; "Log progress" increments a goal (capped at its target, shows a Completed badge).
- **Persistence** — range, sort order, goal progress and added updates are saved in `localStorage` under `mgmt-state-v1`; language under `mgmt-lang`. "Reset demo data" restores the defaults.
- **i18n** — every UI string comes from `locales/en/common.json` and `locales/ar/common.json` (exact key parity); switching to Arabic flips the layout to RTL.

## Tech

React 19, TypeScript, Vite, Tailwind CSS v4, `@phosphor-icons/react`, Manrope font. No backend; all data is deterministic demo data generated in code (no randomness, so values are stable across reloads).

## Run

```bash
npm run dev     # development server
npm run build   # tsc + vite build → dist/
npm run preview # serve the production build
```

## Project structure

- `src/App.tsx` — the whole dashboard (single component file)
- `src/i18n.ts` — locale loading, `t()` helper, language detection (`mgmt-lang`)
- `locales/en/common.json`, `locales/ar/common.json` — all UI strings
- `src/index.css` — Manrope font, Tailwind v4 theme, fade/slide + bar-grow animations
