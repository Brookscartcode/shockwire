"use client";

import { useState } from "react";
import { useFloorGate } from "@/lib/client/floor";
import { Button } from "@/components/ui/button";
import { Composer } from "./composer";

export function PostTradeButton() {
  const gate = useFloorGate();
  const [open, setOpen] = useState(false);
  // Mounted on first open: the composer reads today's date, which can't be prerendered.
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <Button
        variant="people"
        className="mb-3 w-full"
        onClick={() => {
          if (gate("Sign up to post trades, ideas and lessons, and get feedback from the Floor.")) {
            setMounted(true);
            setOpen(true);
          }
        }}
      >
        Post trade
      </Button>
      {mounted ? <Composer open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
