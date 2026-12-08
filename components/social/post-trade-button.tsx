"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function PostTradeButton() {
  const toast = useToast();
  return (
    <Button variant="people" className="mb-3 w-full" onClick={() => toast("Posting opens once accounts are connected.")}>
      Post trade
    </Button>
  );
}
