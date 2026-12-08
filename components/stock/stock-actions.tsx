"use client";

import { guestStore } from "@/lib/client/store";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function StockActions({ symbol }: { symbol: string }) {
  const [guest, setGuest] = guestStore.useStore();
  const toast = useToast();
  const watching = guest.watchlist.includes(symbol);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Button
        variant={watching ? "secondary" : "primary"}
        onClick={() => {
          setGuest({ watchlist: watching ? guest.watchlist.filter((s) => s !== symbol) : [...guest.watchlist, symbol] });
          toast(watching ? `${symbol} removed from watchlist` : `${symbol} added to watchlist`);
        }}
      >
        {watching ? "Remove from watchlist" : "Add to watchlist"}
      </Button>
      <Button variant="secondary" onClick={() => toast("Alerts open with accounts.")}>Set alert</Button>
      <Button variant="people" onClick={() => toast("Posting opens with accounts.")}>Post trade</Button>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(window.location.href);
            toast("Link copied");
          } catch {
            toast("Couldn't copy the link. Copy it from the address bar.", "error");
          }
        }}
      >
        Share
      </Button>
    </div>
  );
}

export function BullBearVote({ symbol, bull }: { symbol: string; bull: number }) {
  const [guest, setGuest] = guestStore.useStore();
  const key = `bb:${symbol}`;
  const vote = guest.votes[key];
  return (
    <div>
      <p className="text-sm font-semibold">Today, are you bullish or bearish on {symbol}?</p>
      {vote ? (
        <p className="mt-2 text-sm text-steel">
          You voted {vote === "yes" ? "bullish" : "bearish"}. The community is {bull}% bullish today.
        </p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="people" onClick={() => setGuest({ votes: { ...guest.votes, [key]: "yes" } })}>Bullish</Button>
          <Button variant="people" onClick={() => setGuest({ votes: { ...guest.votes, [key]: "no" } })}>Bearish</Button>
        </div>
      )}
    </div>
  );
}
