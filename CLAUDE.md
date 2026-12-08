# SHOCKWIRE — working notes for Claude

@AGENTS.md

"See what the world does to the market." A mobile-first Next.js PWA that turns world events into a
feed of measured market reactions. The spec is BUILD_PROMPT.md (kept outside the repo); progress is in
docs/PROGRESS.md, decisions in docs/DECISIONS.md, and the visual system in docs/DESIGN.md.

## Commands

- `pnpm dev`: dev server on :3000
- `pnpm typecheck`, `pnpm lint`, `pnpm test` (Vitest), `pnpm e2e` (Playwright and axe; needs `pnpm build` first, serves on :3100)
- `pnpm build`: production build (Cache Components on, so every route is checked for instant navigation)
- `node scripts/screenshots.mjs <outDir> <baseUrl> <routes...>`: 390×844 and 1440×900 screenshots. Env: `SCALE`, `REDUCED`, `STEP`, `WAIT`, `FULL`.

## Rules

- Every price, limit, threshold and ranking weight lives in `config/`. Never hard-code one in a component.
- Mock-first. `lib/providers/index.ts` picks providers; with no keys it serves the seeded mock world
  (`lib/providers/mock/`). Anything sample shows a "Demo data" badge, and sample events are never
  presented as real news. Publishers in sample data are fictional.
- TypeScript strict. Zod validates every route handler input. No secrets in client code. Server-only
  modules import `server-only`.
- Up/down colors only through `<Move>` (always ▲/▼ and a sign, never color alone) and `PriceFlash`.
- Text colors must pass AA on `glass` and `glass-raised`. `tests/unit/contrast.test.ts` keeps
  `config/theme.ts` and `app/globals.css` in sync.
- Motion: everything decorative switches off under `prefers-reduced-motion`, the in-app reduce-motion
  setting, or `prefers-contrast: more`.

## Next.js 16.5 specifics (read node_modules/next/dist/docs before changing routing)

- `cacheComponents` and `partialPrefetching` are on. Data functions in `lib/data` use `"use cache"` and
  `cacheLife("minutes")`. `Date.now()` is only allowed inside a cache scope or after `await connection()`.
- Read `params` and `searchParams` inside a `<Suspense>` child, never at the top of a page (see
  `app/stocks/[ticker]/page.tsx`).
- Never export constants from a `"use client"` module for server use; shared values go in
  `lib/settings.ts` or `config/`.

## Layout map

- `app/`: routes (feed `/`, `/booming`, `/declining`, `/social`, `/profile`, `/hotspots`, `/database`, `/events/[slug]`, `/stocks/[ticker]`, `/settings`, `/methodology`), API (`/api/quotes`, `/api/search`)
- `components/`: `shell` (top bar, tape, tab bar, rails), `feed`, `movers`, `social`, `profile`, `stock`, `event`, `map`, `ui`
- `lib/`: `data` (cached server reads), `providers` (interfaces, plus `mock`), `feed` and `social` ranking, `impact.ts`, `client` (localStorage stores, quote polling), `utils`
- `config/`: brand, theme, impact, feed, movers, plans, social, xp, notifications
