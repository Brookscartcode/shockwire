import type { EmotionTag, ReactionId } from "@/config/social";
import type { CoachDebrief, PostType, UserProfile } from "@/lib/types";
import type { PlanId } from "@/config/plans";

/** SAMPLE DATA: fictional users and posts for the demo Floor. */

type SeedUser = Omit<UserProfile, "level" | "stats"> & { stats: Omit<UserProfile["stats"], never> };

export const seedUsers: SeedUser[] = [
  { id: "u-01", handle: "tapequeen", displayName: "Mara O.", avatar: 3, bio: "Energy and shipping. I write down every exit before I enter.", xp: 9820, streak: 41, plan: "elite" as PlanId, badges: ["five_calls", "first_ticket", "streak_30", "helpful_10"], followers: 2140, following: 88, joinedDaysAgo: 610, stats: { tradesPosted: 148, winRate: 61, avgReturn: 2.8, bestTrade: 38.4, predictionAccuracy: 64, helpfulGiven: 212 } },
  { id: "u-02", handle: "deltahedge", displayName: "Theo K.", avatar: 7, bio: "Options, small size, lots of notes.", xp: 6410, streak: 12, plan: "pro", badges: ["first_ticket", "helpful_10"], followers: 860, following: 140, joinedDaysAgo: 420, stats: { tradesPosted: 96, winRate: 54, avgReturn: 1.9, bestTrade: 120.0, predictionAccuracy: 58, helpfulGiven: 77 } },
  { id: "u-03", handle: "macro_mo", displayName: "Moana R.", avatar: 11, bio: "Rates, dollar, gold. Patience is a position.", xp: 7720, streak: 27, plan: "pro", badges: ["five_calls", "streak_7", "first_ticket"], followers: 1320, following: 61, joinedDaysAgo: 530, stats: { tradesPosted: 61, winRate: 59, avgReturn: 2.2, bestTrade: 14.6, predictionAccuracy: 69, helpfulGiven: 140 } },
  { id: "u-04", handle: "chipwatch", displayName: "Dev P.", avatar: 1, bio: "Semis only. Learning to size down.", xp: 3110, streak: 4, plan: "free", badges: ["first_ticket"], followers: 302, following: 190, joinedDaysAgo: 210, stats: { tradesPosted: 44, winRate: 48, avgReturn: 0.6, bestTrade: 22.1, predictionAccuracy: 51, helpfulGiven: 18 } },
  { id: "u-05", handle: "quietbid", displayName: "Hana S.", avatar: 14, bio: "Dividend grower. Here for the lessons.", xp: 2280, streak: 9, plan: "free", badges: ["first_ticket", "streak_7"], followers: 140, following: 75, joinedDaysAgo: 160, stats: { tradesPosted: 19, winRate: 63, avgReturn: 1.4, bestTrade: 9.8, predictionAccuracy: 55, helpfulGiven: 31 } },
  { id: "u-06", handle: "gapandgo", displayName: "Luis F.", avatar: 5, bio: "Day trades. Trying to stop revenge trading.", xp: 4020, streak: 2, plan: "pro", badges: ["first_ticket"], followers: 510, following: 230, joinedDaysAgo: 330, stats: { tradesPosted: 210, winRate: 46, avgReturn: -0.3, bestTrade: 31.0, predictionAccuracy: 49, helpfulGiven: 12 } },
  { id: "u-07", handle: "barrelboy", displayName: "Ike N.", avatar: 9, bio: "Oil and refiners.", xp: 1520, streak: 6, plan: "free", badges: ["first_ticket"], followers: 98, following: 44, joinedDaysAgo: 90, stats: { tradesPosted: 23, winRate: 57, avgReturn: 2.1, bestTrade: 17.2, predictionAccuracy: 60, helpfulGiven: 9 } },
  { id: "u-08", handle: "stopsfirst", displayName: "Grace L.", avatar: 12, bio: "Risk manager by day. Stops are a feature.", xp: 8810, streak: 63, plan: "elite", badges: ["five_calls", "streak_30", "helpful_10", "best_lesson"], followers: 3010, following: 52, joinedDaysAgo: 700, stats: { tradesPosted: 120, winRate: 57, avgReturn: 2.4, bestTrade: 21.5, predictionAccuracy: 66, helpfulGiven: 340 } },
  { id: "u-09", handle: "rookie_rae", displayName: "Rae T.", avatar: 2, bio: "Finance student. Posting my mistakes on purpose.", xp: 610, streak: 3, plan: "free", badges: ["first_ticket"], followers: 41, following: 120, joinedDaysAgo: 21, stats: { tradesPosted: 8, winRate: 38, avgReturn: -1.6, bestTrade: 6.3, predictionAccuracy: 44, helpfulGiven: 2 } },
  { id: "u-10", handle: "defensecase", displayName: "Omar B.", avatar: 6, bio: "Aerospace and defense supply chains.", xp: 5230, streak: 15, plan: "pro", badges: ["first_ticket", "streak_7"], followers: 720, following: 64, joinedDaysAgo: 380, stats: { tradesPosted: 52, winRate: 60, avgReturn: 2.0, bestTrade: 28.9, predictionAccuracy: 57, helpfulGiven: 66 } },
  { id: "u-11", handle: "boxship", displayName: "Nina V.", avatar: 10, bio: "Freight rates nerd.", xp: 2950, streak: 8, plan: "free", badges: ["first_ticket"], followers: 260, following: 99, joinedDaysAgo: 240, stats: { tradesPosted: 31, winRate: 55, avgReturn: 3.1, bestTrade: 44.0, predictionAccuracy: 53, helpfulGiven: 22 } },
  { id: "u-12", handle: "slowmoney", displayName: "Ade W.", avatar: 15, bio: "Index investor who reads the news anyway.", xp: 1880, streak: 19, plan: "free", badges: ["streak_7"], followers: 75, following: 33, joinedDaysAgo: 140, stats: { tradesPosted: 6, winRate: 67, avgReturn: 1.1, bestTrade: 5.2, predictionAccuracy: 62, helpfulGiven: 40 } },
];

export interface SeedTrade {
  symbol: string;
  direction: "long" | "short";
  instrument: "shares" | "option";
  option?: { strikeOffsetPct: number; expiryDays: number; right: "call" | "put" };
  /** Trading days ago */
  entryDaysAgo: number;
  /** Entry relative to that day's close, e.g. 1.002. 1.3 would be far outside the day's range. */
  entryFactor: number;
  exitDaysAgo: number | null;
  exitFactor?: number;
  sizePct: number | null;
  emotion: EmotionTag;
}

export interface SeedPost {
  id: string;
  type: PostType;
  authorId: string;
  hoursAgo: number;
  ticker: string | null;
  title: string | null;
  body: string;
  thesis?: string;
  outcome?: string;
  trade?: SeedTrade;
  poll?: { question: string; options: [string, number][] };
  reactions: Partial<Record<ReactionId, number>>;
  debrief?: CoachDebrief;
}

export const seedPosts: SeedPost[] = [
  { id: "p-01", type: "trade", authorId: "u-01", hoursAgo: 0.6, ticker: "FRO", title: null, body: "", thesis: "Tanker rates were already firm. Any Gulf supply scare would push them higher, so I bought a starter with a stop under last week's low.", outcome: "The terminal strike hit this morning. Took half off into the spike and moved my stop to breakeven.", trade: { symbol: "FRO", direction: "long", instrument: "shares", entryDaysAgo: 6, entryFactor: 1.004, exitDaysAgo: null, sizePct: 4, emotion: "patience" }, reactions: { called_it: 41, smart_risk: 28, fire: 12 }, debrief: { verdict: "skilled_win", headline: "A planned entry with a defined stop, helped by a news shock", lesson: "Write the stop before the entry. You did, and it let you hold through the spike." } },
  { id: "p-02", type: "trade", authorId: "u-06", hoursAgo: 1.4, ticker: "NVDA", title: null, body: "", thesis: "Saw it ripping after earnings and jumped in. No plan, honestly.", outcome: "Export news hit an hour later and it dropped hard. Sold at the low.", trade: { symbol: "NVDA", direction: "long", instrument: "shares", entryDaysAgo: 0, entryFactor: 1.012, exitDaysAgo: 0, exitFactor: 0.968, sizePct: 18, emotion: "fomo" }, reactions: { rough_one: 33, great_lesson: 14, lucky: 2 }, debrief: { verdict: "avoidable_loss", headline: "A chased entry at 18% of the account, with no exit plan", lesson: "If you can't say where you'd be wrong, the position is too big." } },
  { id: "p-03", type: "lesson", authorId: "u-08", hoursAgo: 3, ticker: null, title: "Sizing rule that saved my year", body: "I never risk more than 0.5% of the account between entry and stop. On a 4% stop, that caps a position at 12.5%. It sounds boring. It is the reason one bad week never became a bad year.", reactions: { great_lesson: 88, smart_risk: 40, fire: 15 } },
  { id: "p-04", type: "trade", authorId: "u-03", hoursAgo: 5, ticker: "TLT", title: null, body: "", thesis: "Expected a dovish hold. Bought long bonds two days before the decision.", outcome: "The Fed signaled fewer cuts. Stop hit for a small loss. The thesis was wrong, the risk was fine.", trade: { symbol: "TLT", direction: "long", instrument: "shares", entryDaysAgo: 2, entryFactor: 0.998, exitDaysAgo: 0, exitFactor: 0.985, sizePct: 6, emotion: "conviction" }, reactions: { smart_risk: 19, rough_one: 7 }, debrief: { verdict: "unlucky_loss", headline: "A sized, stopped trade on a reasonable thesis that the Fed didn't confirm", lesson: "Holding through a scheduled decision is a bet on the decision. Size it like one." } },
  { id: "p-05", type: "idea", authorId: "u-10", hoursAgo: 7, ticker: "KTOS", title: "Watching drone makers after the budget deal", body: "The budget bill puts real money behind drones and munitions. I'm not in yet; I want to see whether the move holds through the week before I size anything.", reactions: { smart_risk: 12, fire: 6 } },
  { id: "p-06", type: "trade", authorId: "u-11", hoursAgo: 8, ticker: "ZIM", title: null, body: "", thesis: "Red Sea diversions cut effective capacity. Freight rates lead carrier earnings by about a quarter.", outcome: "Carriers announced reroutes today. Still holding, trailing stop at 10%.", trade: { symbol: "ZIM", direction: "long", instrument: "shares", entryDaysAgo: 9, entryFactor: 0.995, exitDaysAgo: null, sizePct: 5, emotion: "conviction" }, reactions: { called_it: 26, smart_risk: 11 } },
  { id: "p-07", type: "trade", authorId: "u-09", hoursAgo: 10, ticker: "TGT", title: null, body: "", thesis: "It looked cheap after falling, so I bought before earnings.", outcome: "They cut guidance and it gapped down 11%. I didn't know earnings were that morning.", trade: { symbol: "TGT", direction: "long", instrument: "shares", entryDaysAgo: 1, entryFactor: 1.0, exitDaysAgo: 0, exitFactor: 0.9, sizePct: 10, emotion: "boredom" }, reactions: { great_lesson: 22, rough_one: 18 }, debrief: { verdict: "avoidable_loss", headline: "Held through earnings without knowing the date", lesson: "Check the earnings calendar before every entry." } },
  { id: "p-08", type: "poll", authorId: "u-07", hoursAgo: 11, ticker: "USO", title: null, body: "Terminal is down with no restart date. How are you positioned?", poll: { question: "Your oil exposure today?", options: [["Adding", 182], ["Holding", 240], ["Trimming", 96], ["No position", 310]] }, reactions: { fire: 5 } },
  { id: "p-09", type: "trade", authorId: "u-02", hoursAgo: 14, ticker: "SMCI", title: null, body: "", thesis: "Bought calls ahead of Nvidia's report as a read-through. Defined risk: premium only, 1% of account.", outcome: "Read-through worked. Sold into the open.", trade: { symbol: "SMCI", direction: "long", instrument: "option", option: { strikeOffsetPct: 5, expiryDays: 14, right: "call" }, entryDaysAgo: 2, entryFactor: 1.0, exitDaysAgo: 0, exitFactor: 1.09, sizePct: 1, emotion: "discipline" }, reactions: { called_it: 17, smart_risk: 21, lucky: 6 }, debrief: { verdict: "lucky_win", headline: "A defined-risk bet that paid off on someone else's earnings", lesson: "Read-through trades depend on the other company. Keep them small, as you did." } },
  { id: "p-10", type: "trade", authorId: "u-04", hoursAgo: 16, ticker: "AMAT", title: null, body: "", thesis: "Shorted equipment names after hearing export rules were coming.", outcome: "Rules came out this morning. Covered half.", trade: { symbol: "AMAT", direction: "short", instrument: "shares", entryDaysAgo: 3, entryFactor: 1.002, exitDaysAgo: null, sizePct: 3, emotion: "conviction" }, reactions: { called_it: 14, smart_risk: 5 } },
  { id: "p-11", type: "lesson", authorId: "u-05", hoursAgo: 20, ticker: null, title: "My checklist before buying anything", body: "1. When are earnings? 2. Where would I be wrong? 3. How much do I lose if I am? 4. Would I buy this if I hadn't seen the headline? If I can't answer all four in a minute, I wait.", reactions: { great_lesson: 61, smart_risk: 22 } },
  { id: "p-12", type: "trade", authorId: "u-07", hoursAgo: 22, ticker: "VLO", title: null, body: "", thesis: "Hurricane track pointed at Gulf refineries. Refiners usually catch a bid when capacity is at risk.", outcome: "Took profits two days later when the storm weakened.", trade: { symbol: "VLO", direction: "long", instrument: "shares", entryDaysAgo: 4, entryFactor: 0.999, exitDaysAgo: 2, exitFactor: 1.004, sizePct: 5, emotion: "patience" }, reactions: { smart_risk: 9, called_it: 6 } },
  { id: "p-13", type: "trade", authorId: "u-06", hoursAgo: 26, ticker: "TSLA", title: null, body: "", thesis: "Lost on NVDA yesterday so I shorted TSLA to make it back.", outcome: "Covered for a loss when it bounced. This is the revenge trade everyone warns about.", trade: { symbol: "TSLA", direction: "short", instrument: "shares", entryDaysAgo: 3, entryFactor: 1.3, exitDaysAgo: 2, exitFactor: 1.02, sizePct: 22, emotion: "revenge" }, reactions: { rough_one: 20, great_lesson: 19 } },
  { id: "p-14", type: "idea", authorId: "u-03", hoursAgo: 28, ticker: "GLD", title: "Gold at a record: what would change my mind", body: "Central-bank buying is steady. What would make me sell: real yields rising fast, or the dollar breaking out. I'm writing that down now so I don't argue with myself later.", reactions: { smart_risk: 24, great_lesson: 10 } },
  { id: "p-15", type: "trade", authorId: "u-08", hoursAgo: 30, ticker: "CEG", title: null, body: "", thesis: "Nuclear operators with spare capacity are the cleanest way to own data-center power demand.", outcome: "Supply deal announced. Trimmed a third, stop raised to entry.", trade: { symbol: "CEG", direction: "long", instrument: "shares", entryDaysAgo: 12, entryFactor: 1.001, exitDaysAgo: null, sizePct: 5, emotion: "patience" }, reactions: { called_it: 35, smart_risk: 30 } },
  { id: "p-16", type: "trade", authorId: "u-12", hoursAgo: 34, ticker: "SPY", title: null, body: "", thesis: "Monthly index buy. Same day, same amount.", outcome: "Nothing to report, which is the point.", trade: { symbol: "SPY", direction: "long", instrument: "shares", entryDaysAgo: 20, entryFactor: 1.0, exitDaysAgo: null, sizePct: 8, emotion: "discipline" }, reactions: { great_lesson: 16, smart_risk: 12 } },
  { id: "p-17", type: "trade", authorId: "u-10", hoursAgo: 40, ticker: "LMT", title: null, body: "", thesis: "Drills near the strait. Defense primes usually react within a day.", outcome: "Small pop, sold too early. Fine.", trade: { symbol: "LMT", direction: "long", instrument: "shares", entryDaysAgo: 2, entryFactor: 0.998, exitDaysAgo: 1, exitFactor: 1.008, sizePct: 4, emotion: "conviction" }, reactions: { smart_risk: 7 } },
  { id: "p-18", type: "lesson", authorId: "u-01", hoursAgo: 46, ticker: null, title: "News trades: the first move is often the wrong one", body: "On conflict headlines, oil spikes first and asks questions later. Half the time it gives the move back within a week once supply turns out fine. I wait for the first pullback, or I don't trade it.", reactions: { great_lesson: 74, smart_risk: 18 } },
  { id: "p-19", type: "trade", authorId: "u-04", hoursAgo: 52, ticker: "TSM", title: null, body: "", thesis: "Bought the dip on drill headlines. Thought it would bounce like last time.", outcome: "Still underwater. No stop. I need to decide what would make me wrong.", trade: { symbol: "TSM", direction: "long", instrument: "shares", entryDaysAgo: 1, entryFactor: 1.0, exitDaysAgo: null, sizePct: 15, emotion: "conviction" }, reactions: { rough_one: 9, great_lesson: 4 } },
  { id: "p-20", type: "trade", authorId: "u-02", hoursAgo: 60, ticker: "KRE", title: null, body: "", thesis: "Bought puts on regional banks after a lender disclosed bond losses. Premium only.", outcome: "Banks slid for two days. Sold the puts.", trade: { symbol: "KRE", direction: "short", instrument: "option", option: { strikeOffsetPct: -4, expiryDays: 21, right: "put" }, entryDaysAgo: 4, entryFactor: 1.0, exitDaysAgo: 2, exitFactor: 0.97, sizePct: 1, emotion: "discipline" }, reactions: { called_it: 13, smart_risk: 15 } },
  { id: "p-21", type: "poll", authorId: "u-08", hoursAgo: 64, ticker: null, title: null, body: "Honest question for the Floor.", poll: { question: "Do you write your stop before you enter?", options: [["Always", 410], ["Usually", 380], ["Sometimes", 260], ["Never", 140]] }, reactions: { great_lesson: 8 } },
  { id: "p-22", type: "trade", authorId: "u-11", hoursAgo: 70, ticker: "MATX", title: null, body: "", thesis: "Port strike means Pacific carriers like Matson pick up some diverted cargo.", outcome: "Up modestly. Holding with a stop at entry.", trade: { symbol: "MATX", direction: "long", instrument: "shares", entryDaysAgo: 3, entryFactor: 1.003, exitDaysAgo: null, sizePct: 4, emotion: "patience" }, reactions: { smart_risk: 8, called_it: 5 } },
  { id: "p-23", type: "trade", authorId: "u-09", hoursAgo: 75, ticker: "GME", title: null, body: "", thesis: "Saw people hyping it online.", outcome: "Lost 14% in two days. Selling and writing down why I bought.", trade: { symbol: "GME", direction: "long", instrument: "shares", entryDaysAgo: 4, entryFactor: 1.015, exitDaysAgo: 2, exitFactor: 0.88, sizePct: 12, emotion: "fomo" }, reactions: { great_lesson: 21, rough_one: 15 } },
  { id: "p-24", type: "lesson", authorId: "u-03", hoursAgo: 80, ticker: null, title: "Know your calendar", body: "Fed days, CPI mornings, jobs Fridays. I keep a sticky note of the week's scheduled events. If my trade depends on one of them, I size for it or I wait until after.", reactions: { great_lesson: 47, smart_risk: 20 } },
  { id: "p-25", type: "trade", authorId: "u-01", hoursAgo: 90, ticker: "OXY", title: null, body: "", thesis: "Producer cut was rumored. Bought a small position with a tight stop.", outcome: "Cut announced. Sold most into the gap.", trade: { symbol: "OXY", direction: "long", instrument: "shares", entryDaysAgo: 6, entryFactor: 0.997, exitDaysAgo: 4, exitFactor: 1.01, sizePct: 3, emotion: "discipline" }, reactions: { called_it: 23, smart_risk: 19 } },
  { id: "p-26", type: "trade", authorId: "u-06", hoursAgo: 96, ticker: "COIN", title: null, body: "", thesis: "Approval headline. Bought the open.", outcome: "Faded all day. Sold flat.", trade: { symbol: "COIN", direction: "long", instrument: "shares", entryDaysAgo: 5, entryFactor: 1.02, exitDaysAgo: 5, exitFactor: 1.0, sizePct: 9, emotion: "fomo" }, reactions: { rough_one: 4, great_lesson: 3 } },
  { id: "p-27", type: "idea", authorId: "u-05", hoursAgo: 100, ticker: "KO", title: "Boring is allowed", body: "While everyone watches oil, I'm adding to a beverage company on schedule. No headline needed.", reactions: { great_lesson: 9 } },
  { id: "p-28", type: "trade", authorId: "u-10", hoursAgo: 110, ticker: "AVAV", title: null, body: "", thesis: "Budget talks pointed to more drone funding. Starter position, stop under the 50-day.", outcome: "Deal announced. Up nicely; trailing stop.", trade: { symbol: "AVAV", direction: "long", instrument: "shares", entryDaysAgo: 8, entryFactor: 1.0, exitDaysAgo: null, sizePct: 4, emotion: "patience" }, reactions: { called_it: 18, smart_risk: 9 } },
  { id: "p-29", type: "trade", authorId: "u-12", hoursAgo: 120, ticker: "NVO", title: null, body: "", thesis: "Held it long term.", outcome: "Trial miss hurt. Not selling on one result, but I'm too concentrated. Trimming to 5%.", trade: { symbol: "NVO", direction: "long", instrument: "shares", entryDaysAgo: 60, entryFactor: 1.0, exitDaysAgo: null, sizePct: 11, emotion: "patience" }, reactions: { rough_one: 6, smart_risk: 5 } },
  { id: "p-30", type: "lesson", authorId: "u-02", hoursAgo: 130, ticker: null, title: "Options aren't cheap just because the price is low", body: "A $1 option that expires worthless is a 100% loss. I size options by the premium I can lose entirely, never by the number of contracts.", reactions: { great_lesson: 39, smart_risk: 16 } },
  { id: "p-31", type: "trade", authorId: "u-07", hoursAgo: 140, ticker: "XLE", title: null, body: "", thesis: "Energy sector looked cheap versus oil. Bought the ETF, not a single name.", outcome: "Working slowly. Holding.", trade: { symbol: "XLE", direction: "long", instrument: "shares", entryDaysAgo: 15, entryFactor: 1.0, exitDaysAgo: null, sizePct: 7, emotion: "patience" }, reactions: { smart_risk: 6 } },
  { id: "p-32", type: "trade", authorId: "u-04", hoursAgo: 150, ticker: "MU", title: null, body: "", thesis: "Earthquake paused competitor fabs. Memory prices could firm.", outcome: "Sold for a quick gain when plants restarted.", trade: { symbol: "MU", direction: "long", instrument: "shares", entryDaysAgo: 4, entryFactor: 1.001, exitDaysAgo: 3, exitFactor: 1.012, sizePct: 5, emotion: "conviction" }, reactions: { called_it: 8, lucky: 4 } },
];

export const badgeCatalog: Record<string, { name: string; description: string }> = {
  first_ticket: { name: "First ticket", description: "Posted your first trade ticket" },
  five_calls: { name: "Five in a row", description: "Five correct prediction calls in a row" },
  streak_7: { name: "Week on the wire", description: "A 7-day streak" },
  streak_30: { name: "Month on the wire", description: "A 30-day streak" },
  helpful_10: { name: "Floor mentor", description: "10 feedback comments marked helpful" },
  best_lesson: { name: "Lesson of the week", description: "Community voted your lesson best of the week" },
};

/** SAMPLE DATA: comment threads on the demo Floor. `hoursAfter` counts from the post's time. */
export interface SeedComment {
  id: string;
  postId: string;
  authorId: string;
  parentId?: string;
  hoursAfter: number;
  body?: string;
  feedback?: { didWell?: string; doBetter?: string };
  helpful?: boolean;
}

export const seedComments: SeedComment[] = [
  { id: "c-01", postId: "p-01", authorId: "u-08", hoursAfter: 0.1, feedback: { didWell: "Stop under last week's low, written before entry. Taking half into the spike locked in the win.", doBetter: "Note how far the stop was in % so the size math is visible to readers." }, helpful: true },
  { id: "c-02", postId: "p-01", authorId: "u-11", hoursAfter: 0.2, body: "Tanker rates were the tell. Did you look at the forward curve too?" },
  { id: "c-03", postId: "p-01", authorId: "u-01", parentId: "c-02", hoursAfter: 0.3, body: "Only spot rates. Forward curve is a good idea, adding it to my checklist." },
  { id: "c-04", postId: "p-01", authorId: "u-09", hoursAfter: 0.4, body: "How do you decide when to take half off instead of all of it?" },
  { id: "c-05", postId: "p-02", authorId: "u-08", hoursAfter: 0.2, feedback: { didWell: "Honest write-up. Selling instead of averaging down kept a bad trade from getting worse.", doBetter: "18% with no stop is the real problem. Pick the exit before the entry, then size so that exit costs under 1%." }, helpful: true },
  { id: "c-06", postId: "p-02", authorId: "u-05", hoursAfter: 0.5, feedback: { doBetter: "Wait for the first pullback after a big earnings move. Chasing the open is where most of my losses came from too." }, helpful: true },
  { id: "c-07", postId: "p-02", authorId: "u-06", parentId: "c-05", hoursAfter: 0.7, body: "Fair. Writing the stop down first from now on." },
  { id: "c-08", postId: "p-03", authorId: "u-04", hoursAfter: 0.5, body: "This is the post I needed. Doing the math on my TSM position now and it's way over." },
  { id: "c-09", postId: "p-03", authorId: "u-08", parentId: "c-08", hoursAfter: 0.8, body: "Start there. Cut to the size your stop allows, not the size your conviction wants." },
  { id: "c-10", postId: "p-03", authorId: "u-12", hoursAfter: 1.2, body: "Does this apply to index buys too, or only trades?" },
  { id: "c-11", postId: "p-04", authorId: "u-01", hoursAfter: 0.4, feedback: { didWell: "Small size, stop respected, and you separated the thesis from the risk in the write-up.", doBetter: "Consider waiting until after the decision when the thesis is the decision itself." }, helpful: true },
  { id: "c-12", postId: "p-04", authorId: "u-02", hoursAfter: 1, body: "Could have used a call spread to cap the loss to the premium." },
  { id: "c-13", postId: "p-05", authorId: "u-07", hoursAfter: 1, body: "What's your signal that the move held? Closing above the breakout level?" },
  { id: "c-14", postId: "p-05", authorId: "u-10", parentId: "c-13", hoursAfter: 1.5, body: "Two closes above it, and volume not fading. Then a starter." },
  { id: "c-15", postId: "p-06", authorId: "u-03", hoursAfter: 1, feedback: { didWell: "Clear thesis with a lead-lag reason, and a trailing stop.", doBetter: "Shipping names gap a lot. Size so a 15% gap against you is survivable." }, helpful: true },
  { id: "c-16", postId: "p-07", authorId: "u-05", hoursAfter: 0.5, feedback: { doBetter: "Check the earnings calendar before every entry. It takes ten seconds." }, helpful: true },
  { id: "c-17", postId: "p-07", authorId: "u-03", hoursAfter: 0.9, feedback: { didWell: "You posted it anyway. That's how you stop repeating it." }, helpful: true },
  { id: "c-18", postId: "p-07", authorId: "u-09", parentId: "c-16", hoursAfter: 1.1, body: "Added a calendar check to my phone. Thanks." },
  { id: "c-19", postId: "p-08", authorId: "u-03", hoursAfter: 0.5, body: "Holding. Not adding into a headline spike." },
  { id: "c-20", postId: "p-08", authorId: "u-12", hoursAfter: 1, body: "No position. Index only, as always." },
  { id: "c-21", postId: "p-09", authorId: "u-08", hoursAfter: 1, feedback: { didWell: "Premium-only risk at 1% is exactly right for a read-through.", doBetter: "Write down what you'd do if the other company missed, before the report." }, helpful: true },
  { id: "c-22", postId: "p-10", authorId: "u-02", hoursAfter: 2, body: "What's the plan for the other half if the rules get softened?" },
  { id: "c-23", postId: "p-11", authorId: "u-09", hoursAfter: 2, body: "Printing this checklist." },
  { id: "c-24", postId: "p-13", authorId: "u-08", hoursAfter: 1, feedback: { didWell: "You named it. That's the first step.", doBetter: "After a loss, take the rest of the day off from new entries. 22% to 'make it back' is how a bad day becomes a bad month." }, helpful: true },
  { id: "c-25", postId: "p-13", authorId: "u-01", hoursAfter: 1.5, feedback: { doBetter: "Your entry price is outside that day's range. Double-check the fill so your record stays honest." }, helpful: true },
  { id: "c-26", postId: "p-13", authorId: "u-06", parentId: "c-24", hoursAfter: 2, body: "Day-off rule is going on a sticky note." },
  { id: "c-27", postId: "p-15", authorId: "u-10", hoursAfter: 2, body: "Nice. How did you pick spare capacity as the angle?" },
  { id: "c-28", postId: "p-18", authorId: "u-07", hoursAfter: 2, body: "Saw this exactly with the terminal strike. Spike, then half of it gone in three days." },
  { id: "c-29", postId: "p-19", authorId: "u-08", hoursAfter: 1, feedback: { doBetter: "15% with no stop on a geopolitical headline. Decide your exit today, then size to it." }, helpful: true },
  { id: "c-30", postId: "p-21", authorId: "u-05", hoursAfter: 1, body: "Usually. The times I didn't are my worst trades." },
  { id: "c-31", postId: "p-23", authorId: "u-01", hoursAfter: 1, feedback: { didWell: "Cut it and wrote it down. Good.", doBetter: "Hype posts are not a thesis. Ask what you'd need to believe for the price to keep going." }, helpful: true },
  { id: "c-32", postId: "p-23", authorId: "u-05", hoursAfter: 2, body: "Been there. The write-up is worth more than the loss." },
];

/**
 * SAMPLE DATA: each user's closed-trade log beyond their featured posts, so leaderboards and stats are
 * computed from trades (with prices from the mock market) rather than typed in.
 */
export const tradeFocus: Record<string, { symbols: string[]; trades: number; sizePct: [number, number]; skill: number }> = {
  "u-01": { symbols: ["FRO", "STNG", "DHT", "OXY", "XLE"], trades: 9, sizePct: [2, 5], skill: 0.7 },
  "u-02": { symbols: ["NVDA", "AMD", "SMCI", "TSLA"], trades: 8, sizePct: [1, 2], skill: 0.6 },
  "u-03": { symbols: ["TLT", "GLD", "SPY", "JPM"], trades: 7, sizePct: [4, 7], skill: 0.65 },
  "u-04": { symbols: ["AMAT", "TSM", "MU", "AMD"], trades: 7, sizePct: [5, 15], skill: 0.45 },
  "u-05": { symbols: ["KO", "PG", "JNJ"], trades: 5, sizePct: [3, 6], skill: 0.6 },
  "u-06": { symbols: ["TSLA", "COIN", "NVDA", "SMCI"], trades: 10, sizePct: [8, 20], skill: 0.35 },
  "u-07": { symbols: ["XOM", "VLO", "MPC", "OXY"], trades: 6, sizePct: [4, 7], skill: 0.55 },
  "u-08": { symbols: ["CEG", "VST", "XLE", "SPY"], trades: 8, sizePct: [2, 5], skill: 0.7 },
  "u-09": { symbols: ["TSLA", "COIN", "GME"], trades: 4, sizePct: [8, 12], skill: 0.35 },
  "u-10": { symbols: ["LMT", "NOC", "RTX", "KTOS", "AVAV"], trades: 7, sizePct: [3, 5], skill: 0.6 },
  "u-11": { symbols: ["ZIM", "MATX", "FRO"], trades: 6, sizePct: [3, 6], skill: 0.55 },
  "u-12": { symbols: ["SPY"], trades: 2, sizePct: [5, 8], skill: 0.5 },
};

export const logTheses = [
  "Setup matched my checklist: trend up, a pullback to support, and a stop I could live with.",
  "Sector was lagging the news. Small position, stop below the week's low.",
  "Earnings were two weeks out, so I had room. Planned exit at the prior high.",
  "Followed the sector ETF lower and waited for a reversal day before buying.",
  "Breakout on volume after a quiet month. Starter size, stop under the base.",
  "Thought the selloff was overdone. Smaller than usual because I was early.",
];

export const logOutcomes = {
  win: [
    "Hit my target and sold as planned.",
    "Trailed the stop up and got stopped out in profit.",
    "Took profits into strength. Left some on the table, which is fine.",
  ],
  loss: [
    "Stop hit. The plan worked; the trade didn't.",
    "Broke support the next day. Out for a small loss.",
    "Sold too late. Next time I'll respect the stop I wrote down.",
  ],
};
