# SHOCKWIRE design sheet

The concept is a **signal room**, restyled in December 2026 to **black with a quiet purple**.
Black carries everything; a muted lavender purple is the one accent, used sparingly (active tab, selected
filter outline, links, gains). Losses are a quiet gray, not red. Every other hue is a soft tint in that family. One modern typeface (Onest) everywhere, Geist Mono only for readouts. No glow,
no scanlines by default. Dark theme only.

This file is the contract for every screen. `BUILD_PROMPT.md` section 2 is the source; where the two
differ, the build prompt wins and this file gets fixed.

## 1. Tokens

All colors are CSS variables in `app/globals.css`, mirrored in `config/theme.ts` (which the contrast test
reads). Tailwind utilities map to them through `@theme inline`, so `bg-glass`, `text-ice`, `border-gridline`
and so on.

| Token | Hex | Its one job | Tailwind |
|---|---|---|---|
| `--void` | `#000000` | Page background | `bg-void` |
| `--glass` | `#0D0D0F` | Panels and surfaces | `bg-glass` |
| `--glass-raised` | `#16161A` | Sheets, modals, pressed/hover | `bg-glass-raised` |
| `--gridline` | `#26262B` | Decorative dividers, chart grids only | `border-gridline` |
| `--ice` | `#F2F2F4` | Primary text | `text-ice` |
| `--steel` | `#A2A2AA` | Secondary text; form-field borders | `text-steel` |
| `--signal` | `#B9A6F0` | Brand (quiet purple), active tab, links, focus, impact 1–2 | `text-signal` |
| `--amber` | `#D8D2BF` | Developing, warnings, impact 3 | `text-amber` |
| `--sunset` | `#C9BBF2` | Breaking, impact 4–5 | `text-sunset` |
| `--magenta` | `#D6CCF5` | People: Social tab, reactions, comments | `text-magenta` |
| `--violet` | `#C4B8EA` | Paid plans and upgrade moments only | `text-violet` |
| `--up` | `#B9A6F0` | Price up, purple (`#8CC8FF` in colorblind mode) | `text-up` |
| `--down` | `#A2A2AA` | Price down, quiet gray (`#FFB35C` in colorblind mode) | `text-down` |

Rules we enforce in code:

- `--up`/`--down` are only used by `<Move>` and `<PriceFlash>`; nothing else imports them.
- Direction always carries ▲/▼ and +/− (`<Move>` renders both; colorblind mode only swaps hues).
- `tests/unit/contrast.test.ts` checks every text and accent color against `--glass` and `--glass-raised`
  at 4.5:1.
- Glow is now a soft purple ring (`--glow: 0 0 0 3px rgb(185 166 240 / .22)`), only on focus rings, the active tab and live dots.
  Panels never get drop shadows.

Radius: `--r-panel: 12px` (panels, rows), `--r-sheet: 20px` (bottom sheets, modals), `9999px` (chips and
toggles only).

Spacing is a 4px grid. Hairline dividers are 1px `--gridline`.

## 2. Type

| Family | Weights | Used for |
|---|---|---|
| Onest (`font-display`) | 600, 700 | Headlines, big prices, section titles, 18px and up |
| Onest (`font-sans`) | 400, 500, 600 | Body, UI, every other number (`tabular-nums` on by default) |
| Geist Mono (`font-readout`) | 500, 600 | Ticker tape, tickers, impact number, leaderboard tables, and nothing else. Uppercase lives only here. `font-size-adjust: 0.4` keeps the old VT323 sizes |

Scale (major third), as Tailwind sizes: `text-xs` 12, `text-sm` 14, `text-base` 16, `text-lg` 20,
`text-xl` 25, `text-2xl` 31, `text-3xl` 39, `text-4xl` 49. Event headline: `clamp(28px, 7vw, 44px)`
with line-height 1.05. Body measure: `max-w-[70ch]`.

## 3. Shapes per content type

| Content | Form | Not this |
|---|---|---|
| Event | Full-screen **transmission**: status strip, huge headline, ripple chips, reaction chart, analog, sources; a vertical action rail on the right | A card in a grid |
| Mover | Dense **terminal row**: rank, monogram, ticker, price, big %, sparkline, chips, catalyst line; hairline dividers | Rounded cards |
| Social post | **Trade ticket**: trade data in a grid above a perforated divider (punched-hole edge), story and feedback below | A tweet clone |
| Profile | **Arcade player card**: pixel avatar, level, XP bar, streak, badges in a framed cabinet panel | A settings form |
| Leaderboard | **High-score table** in VT323, rank, initials-style handle, score | A sortable data grid |
| Market pulse | Two-column tape readout of top gainers/losers | A chart dashboard |

## 4. Wireframes (390px)

```
┌───────────────────────────────────────┐   TOP BAR (56px)
│ ◎ SHOCKWIRE      ⌕  🔔  [Upgrade]     │   wordmark + radar glyph, search, alerts,
├───────────────────────────────────────┤   violet chip for free users
│ SPX 5,912 ▲0.4%  WTI 78.2 ▼1.1%  GLD …│   TICKER TAPE (28px, VT323, scrolling)
├───────────────────────────────────────┤
│ [Feed][Hotspots][Database]  Demo data │   NEWS: segmented control
│ (For you)(All)(Conflict)(Energy)…  ⚙  │   filter chips row (scrolls), region/impact sheet
├───────────────────────────────────────┤
│ CONFLICT  [IL] 23m ago     ■ Breaking │   1 status strip
│                                       │
│ Drone strike halts loading            │   2 headline (types on)
│ at a Gulf export terminal             │
│                                       │   3 summary + why it matters
│ Two sentences of plain summary…       │
│ Why it matters for markets: …         │
│                                       │   4 impact meter
│ ▰▰▰▰▱  Impact 4 of 5  predicted       │
│                                       │   5 market ripple chips, sorted by size
│ (XLE ▲2.4%) (USO ▲3.1%) (JETS ▼1.8%)  │
│ ┌───────────────────────────────────┐ │   6 reaction chart, event marker
│ │      ╱╲__╱‾‾‾ │ ← event           │ │
│ └───────────────────────────────────┘ │
│ Last time this happened: Abqaiq 2019 ›│   7 analog
│ 6 sources: Reuters, AP, FT …          │   8 sources
│                                  ◆ ♥  │   action rail (react, comment, save,
│                                  ◆ ✎  │   share, follow) on the right edge
├───────────────────────────────────────┤
│ [News] [Booming] [Declining] [Social] [Profile] │  TAB BAR (64px + safe area)
└───────────────────────────────────────┘

BOOMING / DECLINING
┌───────────────────────────────────────┐
│ Booming                    Demo data  │
│ [1D][1W][1M][YTD]                     │   timeframe segmented
│ (Top gainers)(Most active)(Unusual …) │   view chips
│ Sector ▾  Cap ▾  Price ▾   ☑ Quality  │
├───────────────────────────────────────┤
│ 01 (NV) NVDA  Nvidia        ▲ +8.42%  │   terminal row
│    $142.18  +$11.04   ~~~sparkline~~~ │
│    3.2× usual volume · $3.4T · Tech   │   chips (not middle dots: real chips)
│    Catalyst: Export rules eased  6 src│
│    Bulls ▰▰▰▰▰▰▱▱ 74%   Momentum 81   │
├─────────────── hairline ──────────────┤
│ 02 …                                  │
```

Declining adds a three-part bar per row: `Market ▮▮ Sector ▮▮▮ Stock ▮▮▮▮▮▮` and risk-flag chips.

```
SOCIAL: THE FLOOR
┌───────────────────────────────────────┐
│ The Floor     (For you)(Following)(Wins)(Losses)(Lessons)
├───────────────────────────────────────┤
│ ┌ TRADE TICKET ───────── Self-reported┐│
│ │ @tapequeen  Lv 12 Tape reader  2h   ││
│ │ LONG  XLE  Shares                   ││
│ │ Entry  $88.10  Mar 3                ││
│ │ Exit   $93.40  Mar 9     ▲ +6.02%   ││
│ │ Size 4% of portfolio · Patience     ││
│ │○ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─○││  perforation with punched holes
│ │ Why I entered: …                    ││
│ │ What happened: …                    ││
│ │ [Called it 12][Smart risk 4] 💬 9   ││  reactions (magenta)
│ │ User post. Not investment advice.   ││
│ └─────────────────────────────────────┘│
│ HIGH SCORES (weekly, self-reported)    │  VT323 table
│ 1ST  TAPEQUEEN   +4.1   12 TRADES      │
```

```
PROFILE
┌───────────────────────────────────────┐
│ ╔═══════════ PLAYER 1 ═══════════════╗│  framed cabinet panel
│ ║ [pixel avatar]  @you               ║│
│ ║ Lv 7 Floor runner   ▰▰▰▰▱▱ 1,240 XP║│
│ ║ Streak 5 days   [Pro]              ║│
│ ╚════════════════════════════════════╝│
│ Stats grid: trades · win rate · avg   │
│ [My posts][Watchlist][Saved][Predictions][Badges]
│ Watchlist rows with mini quotes       │
│ Settings ›                            │
```

### Desktop (1440px)

```
┌ top bar ───────────────────────────────────────────────────────────────┐
├ ticker tape ───────────────────────────────────────────────────────────┤
│ LEFT RAIL 280      │   CENTER COLUMN (max 560, phone-shaped cards)  │ RIGHT RAIL 320 │
│ Watchlist          │   active tab                                    │ Live movers   │
│ NVDA 142.18 ▲8.4%  │                                                 │ Developing    │
│ …                  │                                                 │ stories       │
│                    │        ┌ floating dock, max 640, centered ┐     │               │
└────────────────────┴────────┴──────────────────────────────────┴─────┴───────────────┘
```

At 768px the left rail is hidden; at 1024px+ both rails show.

## 5. Signature details

- Ticker tape: CSS marquee (transform only), pauses on hover/focus/touch, VT323. Reduced motion: a static
  line that swaps item every 4s.
- Impact meter: five segments; colors per level; level 5 pulses (2.4s), not under reduced motion. Label
  "Impact 4 of 5", tooltip explains predicted vs measured.
- Screen effects: `data-fx="off|subtle|full"` on `<html>`, default off. Subtle = 4% scanlines + vignette. Full adds a
  slow roll and bloom. Forced off by `prefers-reduced-motion` and `prefers-contrast: more`.
- Radar: dotted world map (d3-geo, Natural Earth 110m via world-atlas), blips cyan/amber, conic sweep.
- Price flash: 15% `--up`/`--down` background for 600ms when a value changes.
- Icons: simple 24px line icons (1.75 stroke, round caps) in `components/icons/pixel.tsx`; the active tab label is white with a purple underline.

## 6. Motion

One orchestrated moment per event card (the transmission): headline types on word by word (≤500ms),
meter charges segment by segment, ripple chips count up. Once per card per session (sessionStorage),
instant under reduced motion. Everything else answers a user action, Motion springs 150–250ms.

Micro-interactions (added December 2026 after a survey of ~100 products; see `docs/RESEARCH-motion.md`).
Each one answers a tap or a data change, and all of them stop under reduced motion, the in-app setting
and `prefers-contrast: more`:

| Pattern | Where | How |
|---|---|---|
| Odometer digits | `LivePrice`, watchlist rail, reaction counts | `<RollingNumber>`: real digits stay as text, `::after` columns slide 450ms |
| Chart scrubbing | Reaction chart, six-month stock chart | `useScrub()` (pointer, or focus and arrow keys, `role="slider"`); readout swaps to the picked point |
| Sliding active indicator | Tab bar, `<Segmented>` | Motion `layoutId`, `motionTiming.spring` |
| Press give | `Button`, segments, tabs, reactions | `.press`: scale .97 for 60ms on `:active` |
| Reaction pop | Floor reactions | `.pop` once on the reaction you just added |
| Line draw | `<Sparkline>` | `.line-draw` (pathLength 1) once on mount, 700ms |
| XP charge | Player card | Segments fill left to right with a 30ms stagger |
| Loading sheen | `<Skeleton>` | Slow 1.6s sheen in place of the blinking pulse |

## 7. Cut list: generic defaults removed

- No identical rounded cards with grey shadows: each content type has its own form (table above).
- No gradient hero, no "glassmorphism" blur.
- No one-accented-word headlines, no tracked-out all-caps eyebrow labels above headings.
- Metadata is not strung together with middle dots: it goes in chips or separate cells.
- Buttons never end with "→".
- No fade-up-on-scroll.
- No hover animation on every element; hover only changes the surface to `--glass-raised`.
- No avatar circles with initials as a generic fallback: monograms are square, pixel-edged.
- No emoji icons in UI chrome: custom pixel SVGs.
