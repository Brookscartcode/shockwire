# Motion and feature research (December 2026)

Goal: find the animations that pull people into well-loved products, add the ones that fit Shockwire's
quiet black-and-purple look, and list the features that would make Shockwire better than TradingView and
similar tools.

How this was gathered: a desk survey of 100 products, drawn from their public apps and sites as they are
widely documented (design teardowns, reviews, case studies and the products' own pages), plus a few
targeted reads (TradingView review and complaint threads, Benzinga Pro reviews, Robinhood design
critiques). Not every site was opened live during this pass.

## What we kept, and why

The products people come back to share one habit: motion tells you **something changed** or **you did
something**. It is almost never decoration. That matches the design sheet's rules (no fade-up-on-scroll,
no hover animation on everything), so the shortlist is eight patterns, all tied to data or a tap.

| # | Pattern | Seen at | In Shockwire |
|---|---|---|---|
| 1 | Odometer digits roll to a new price | Robinhood, Coinbase, Kalshi, Stripe Dashboard, Apple Stocks | Live prices, watchlist rail, reaction counts |
| 2 | Scrub a chart to read any point; the headline value follows your finger | Robinhood, Coinbase, Apple Stocks, Google Finance, Fey, Strava | Event reaction chart (move vs the event price) and the six-month stock chart |
| 3 | Active tab or segment slides to the new choice | Linear, Vercel, Apple.com, Arc, Notion, Stripe | Tab bar and every segmented control |
| 4 | Small "give" when you press | iOS controls, Arc, Raycast, Duolingo, Cash App | Buttons, tabs, segments, reactions |
| 5 | One pop when you react | X, Threads, Instagram, Bluesky, Slack | Floor reactions |
| 6 | Sparklines draw in once | Stripe Dashboard, Linear Insights, Robinhood, Vercel Analytics | Mover rows |
| 7 | Progress bars charge up | Duolingo, Strava, Xbox, Apple Fitness | XP bar on the player card |
| 8 | Loading shimmer instead of a blink | YouTube, LinkedIn, Facebook, Vercel | All skeletons |

### Seen and deliberately left out

These are common, but they read as template or "AI-generated" sites, or they work against a finance product:

- Cursor spotlights, glowing card borders, 3D tilt cards, magnetic buttons (Framer and template sites).
- Fade-up-on-scroll for every block, parallax heroes, scroll-jacking smooth scroll.
- Gradient text and animated gradient backgrounds.
- Confetti on trades. Robinhood removed its confetti in 2021 after regulators called it gamification;
  on a market-news app it would undercut trust.
- Auto-playing hero video and looping background animation.

## The 100 products surveyed

**Trading and markets (30):** TradingView, Robinhood, Webull, moomoo, Yahoo Finance, Google Finance,
Apple Stocks, Koyfin, Finviz, Bloomberg, Reuters Markets, CNBC, MarketWatch, Seeking Alpha, Benzinga Pro,
Unusual Whales, Stocktwits, Public, eToro, Coinbase, Kraken, Polymarket, Kalshi, Fidelity, Schwab
thinkorswim, Interactive Brokers, Morningstar, Investing.com, Fey, Quartr.

**News and media (14):** New York Times, The Guardian live blogs, Axios, The Verge, Apple News, Ground
News, Financial Times, The Information, Semafor, Flipboard, Perplexity Discover, BBC News, AP News,
Morning Brew.

**Social and consumer (22):** X, Threads, Bluesky, Instagram, TikTok, Reddit, YouTube, Discord, Snapchat,
Pinterest, LinkedIn, Twitch, Substack, Letterboxd, Spotify, Duolingo, Strava, Airbnb, Uber, DoorDash,
Cash App, Revolut.

**Product and SaaS (24):** Linear, Stripe, Vercel, Arc, Raycast, Notion, Figma, Framer, GitHub,
Superhuman, Apple.com, Notion Calendar, Loom, Slack, Cal.com, Resend, Clerk, Supabase, Railway, Things,
Mercury, Ramp, Monzo, Wealthsimple.

**Live data and maps (10):** Flightradar24, Windy, ESPN Gamecast, FotMob, Google Maps, Apple Weather,
Our World in Data, Wikipedia page previews, GitHub contribution graph, Downdetector.

## Features that would put Shockwire ahead of TradingView

TradingView is the best charting tool, but it starts from the chart, not the cause. Its most repeated
complaints: the free plan (two indicators, one alert, delayed data), news that sits beside the chart
rather than explaining it, and a steep learning curve. Shockwire starts from the event, so it should lean
into "why did it move" everywhere.

Ranked by value for effort:

1. **Event alerts, not just price alerts.** "Tell me when something in Energy or the Gulf moves a stock
   on my watchlist" (Benzinga Signals, Unusual Whales). Generous on the free plan, where TradingView is
   stingiest. Web push from the PWA.
2. **"Why is it moving" on every mover and alert.** One line naming the event, linked to the
   transmission (Benzinga WIIM, Robinhood's AI summaries). Shockwire already has the catalyst line; make
   it the push text and the share text.
3. **Analog overlay.** Scrub the current reaction against "last time this happened", drawn on the same
   chart (Bloomberg event studies, Koyfin). Nobody makes this easy, and it is Shockwire's idea.
4. **Command palette (⌘K).** Jump to any ticker, event or story from the keyboard (Linear, Raycast,
   Koyfin, Bloomberg's function bar).
5. **Calendar with expected move.** Earnings, central banks and scheduled events, then the measured
   reaction once they land (Fey, Quartr, Investing.com).
6. **Shareable event cards.** Open Graph images for each transmission and trade ticket so links look
   good on X, Reddit and iMessage (Polymarket embeds, Strava share cards). Main growth loop.
7. **Daily recap and a yearly "Wrapped".** "Since you were last here" already exists; add a 60-second
   morning brief (text, later audio like Benzinga squawk) and a year-end recap of your calls (Spotify
   Wrapped, Strava Year in Sport).
8. **Prediction scorecards.** Track Floor calls against what happened and rank by accuracy, not
   popularity (Kalshi, Polymarket, Stocktwits sentiment).
9. **Hotspots replay.** A time scrubber on the map that replays the week's events and their ripples
   (Flightradar24 playback, Windy).

### Status (December 2026)

Built in PR 3: ⌘K palette (search sheet with page jumps and arrow keys), analog overlay on event charts,
`/calendar` with expected and measured moves, link-preview cards for events
(`app/events/[slug]/opengraph-image.tsx`), Hotspots replay, the Calls scorecard in High scores, and
`/wrapped`. Event alerts, "why it's moving" and the daily brief are in PR 2 (Phase 5), so they were not
duplicated here. All new screens run on the demo world and show the Demo data badge.

Sources read for this pass:

- [TradingView deep dive, 2026 (DEV)](https://dev.to/pickuma/tradingview-deep-dive-what-the-charting-platform-actually-delivers-in-2026-3j4l)
- [TradingView reviews (Trustpilot)](https://www.trustpilot.com/review/tradingview.com?page=8)
- [Benzinga Pro review (LuxAlgo)](https://www.luxalgo.com/blog/benzinga-pro-review-is-news-edge-worth-cost/)
- [Design critique: Robinhood iOS (Pratt IxD)](https://ixd.prattsi.org/2025/02/design-critique-robinhood-ios-app/)
- [Robinhood and Lottie (LottieFiles case study)](https://lottiefiles.com/case-studies/robinhood)
- [Robinhood stock trading design (Bloomberg)](https://www.bloomberg.com/features/2021-robinhood-stock-trading-design)
