import type { AccountAction, AccountState } from "./schema";

type Diffable = Pick<AccountState, "watchlist" | "savedEvents" | "followedStories" | "votes" | "reactions">;

function setDiff(prev: string[], next: string[]) {
  const a = new Set(prev);
  const b = new Set(next);
  return { added: next.filter((x) => !a.has(x)), removed: prev.filter((x) => !b.has(x)) };
}

/**
 * Turns a state change made by a component into the actions the server understands.
 * Components keep editing one plain object; signed-in users get each change persisted.
 */
export function diffState(prev: Diffable, next: Diffable): AccountAction[] {
  const out: AccountAction[] = [];
  const wl = setDiff(prev.watchlist, next.watchlist);
  wl.added.forEach((symbol) => out.push({ type: "watchlist", symbol, op: "add" }));
  wl.removed.forEach((symbol) => out.push({ type: "watchlist", symbol, op: "remove" }));

  const saved = setDiff(prev.savedEvents, next.savedEvents);
  saved.added.forEach((eventId) => out.push({ type: "save", eventId, op: "add" }));
  saved.removed.forEach((eventId) => out.push({ type: "save", eventId, op: "remove" }));

  const stories = setDiff(prev.followedStories, next.followedStories);
  stories.added.forEach((storyId) => out.push({ type: "followStory", storyId, op: "add" }));
  stories.removed.forEach((storyId) => out.push({ type: "followStory", storyId, op: "remove" }));

  for (const [key, vote] of Object.entries(next.votes)) {
    if (prev.votes[key] === vote) continue;
    if (key.startsWith("bb:")) out.push({ type: "sentiment", symbol: key.slice(3), vote: vote === "yes" ? "bull" : "bear" });
    else if (!prev.votes[key]) out.push({ type: "vote", predictionId: key, vote });
  }

  const reacts = setDiff(Object.keys(prev.reactions), Object.keys(next.reactions));
  reacts.added.forEach((eventId) => out.push({ type: "react", eventId, op: "add" }));
  reacts.removed.forEach((eventId) => out.push({ type: "react", eventId, op: "remove" }));
  return out;
}
