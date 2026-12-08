"use client";

import { useState } from "react";
import { floorAction, FloorRequestError, useFloorGate } from "@/lib/client/floor";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function FollowButton({ userId, handle, following }: { userId: string; handle: string; following: boolean }) {
  const gate = useFloorGate();
  const toast = useToast();
  const [on, setOn] = useState(following);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (!gate(`Sign up to follow @${handle}.`)) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      await floorAction({ type: "follow", userId, follow: next });
    } catch (err) {
      setOn(!next);
      toast(err instanceof FloorRequestError ? err.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant={on ? "secondary" : "people"} aria-pressed={on} disabled={busy} onClick={toggle}>
      {on ? "Following" : `Follow @${handle}`}
    </Button>
  );
}
