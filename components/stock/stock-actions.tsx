"use client";

import { useState } from "react";
import { useUserState } from "@/lib/client/account";
import { useFloorGate } from "@/lib/client/floor";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Composer } from "@/components/social/composer";
import { AlertSheet } from "./alert-sheet";

export function StockActions({ symbol, price }: { symbol: string; price: number }) {
  const [guest, setGuest] = useUserState();
  const toast = useToast();
  const gate = useFloorGate();
  const [alertOpen, setAlertOpen] = useState(false);
  const [composer, setComposer] = useState<"closed" | "open" | "mounted">("closed");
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
      <Button
        variant="secondary"
        onClick={() => {
          if (gate("Create a free account to set price alerts.")) setAlertOpen(true);
        }}
      >
        Set alert
      </Button>
      <Button
        variant="people"
        onClick={() => {
          if (gate("Create a free account to post trades on the Floor.")) setComposer("open");
        }}
      >
        Post trade
      </Button>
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
      {alertOpen ? <AlertSheet symbol={symbol} price={price} open={alertOpen} onOpenChange={setAlertOpen} /> : null}
      {composer !== "closed" ? <Composer open={composer === "open"} onOpenChange={(o) => setComposer(o ? "open" : "mounted")} initialSymbol={symbol} /> : null}
    </div>
  );
}

export function BullBearVote({ symbol, bull }: { symbol: string; bull: number }) {
  const [guest, setGuest, { requireAccount }] = useUserState();
  const cast = (v: "yes" | "no") => {
    setGuest({ votes: { ...guest.votes, [key]: v } });
    requireAccount("vote", "Vote saved on this device. Create a free account to keep your votes.");
  };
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
          <Button variant="people" onClick={() => cast("yes")}>Bullish</Button>
          <Button variant="people" onClick={() => cast("no")}>Bearish</Button>
        </div>
      )}
    </div>
  );
}
