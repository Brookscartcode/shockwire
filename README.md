# SHOCKWIRE

**See what the world does to the market.** A mobile-first web app that turns world events into a swipeable
feed of measured market reactions, with movers, a trading floor and a world radar.

It runs with no API keys: the app ships with a seeded demo world, and everything sample is marked
"Demo data". Not investment advice.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm lint` | ESLint |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm build && pnpm e2e` | End-to-end and accessibility tests (Playwright and axe) |

See `docs/` for the design system, progress and decisions, and `.env.example` for optional configuration.
