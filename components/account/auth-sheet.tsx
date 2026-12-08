"use client";

import { Sheet } from "@/components/ui/sheet";
import { EmailSignIn } from "./email-sign-in";

/** Opened at a guest's first save, vote, follow, comment, post or alert. */
export function AuthSheet({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (o: boolean) => void; reason?: string }) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Keep it on every device"
      description={reason ?? "Sign in or create a free account to keep your watchlist, saves and votes."}
    >
      <div className="pb-4">
        <EmailSignIn autoFocus />
      </div>
    </Sheet>
  );
}
