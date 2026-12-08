import type { Metadata } from "next";
import { getFeedSnapshot, getWatchQuotes } from "@/lib/data";
import { marketData } from "@/lib/providers";
import type { UserProfile } from "@/lib/types";
import { ProfileClient } from "@/components/profile/profile-client";

export const metadata: Metadata = { title: "Profile" };

const GUEST: UserProfile = {
  id: "guest",
  handle: "guest",
  displayName: "Guest player",
  avatar: 99,
  bio: "",
  xp: 0,
  level: 1,
  streak: 0,
  plan: "free",
  badges: [],
  followers: 0,
  following: 0,
  joinedDaysAgo: 0,
  stats: { tradesPosted: 0, winRate: 0, avgReturn: 0, bestTrade: 0, predictionAccuracy: 0, helpfulGiven: 0 },
};

export default async function ProfilePage() {
  const [feed, tickers] = await Promise.all([getFeedSnapshot(), marketData().listTickers()]);
  const quotes = await getWatchQuotes(tickers.map((t) => t.symbol));
  const events = [...feed.live, ...feed.archive].map((e) => ({ id: e.id, slug: e.slug, title: e.title, tickers: e.tickers, prediction: e.prediction }));
  return (
    <div className="mx-auto max-w-2xl px-3 pt-6 sm:px-4">
      <h1 className="sr-only">Your profile</h1>
      <ProfileClient guest={GUEST} events={events} tickers={quotes} />
    </div>
  );
}
