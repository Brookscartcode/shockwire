# Progress

## Phase 1: shell, design system, mock world, core screens (done)

- Design system: tokens and type scale in `app/globals.css` and `config/theme.ts`, pixel icon set,
  screen effects (off/subtle/full), colorblind pair, reduced motion. See docs/DESIGN.md.
- Seeded mock world: about 180 real tickers with simulated prices, 43 sample events (33 live, 10 archive),
  12 hotspots, 8 stories, 12 users, 32 posts and 5 playbooks. It is deterministic per minute, with 5-second live ticks.
- Screens: impact feed (card zero, transmission reveal, impact meter, reaction chart, prediction,
  interstitials, caught-up card, J/K and arrow keys), hotspots radar, event database, Booming and Declining
  (terminal rows, attribution, momentum, quality filter, timeframes and views), the Floor (trade tickets,
  high scores, filters), guest profile (player card, watchlist), event detail, stock detail, settings
  and methodology.
- Desktop: three columns with watchlist rail, main column and live movers/stories rail; floating dock.
- Tests: 41 unit tests (mock world, impact levels, feed ranking and layout, the Floor, color contrast)
  and 28 e2e tests (shell, tab navigation, J/K, reduced motion, and axe on 10 routes in two viewports).
- Lighthouse accessibility: 100 on /, /booming and /social; 99 on /profile.

### Known issues

- A React text-hydration warning (#418) appeared once on desktop in production and did not reproduce
  in about 50 further loads. Likely cause: a one-minute cache entry revalidating between the prerendered
  shell and the streamed payload, so a price differs by one tick. React recovers by client rendering.
  Revisit when real providers land.
- Charts are hand-rolled SVG. Lightweight Charts is installed for Phase 2.
- Checkout, alerts, posting and sign-up are UI only and say so in a toast.

## Phase 2: accounts and persistence (next)

Plain Postgres locally, with a Supabase-compatible schema and auth (see DECISIONS).
