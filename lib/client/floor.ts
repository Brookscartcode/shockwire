"use client";

import { useCallback } from "react";
import type { FloorAction } from "@/lib/floor/schema";
import { useAccount } from "@/lib/client/account";
import { useToast } from "@/components/ui/toast";

export class FloorRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public field?: string,
  ) {
    super(message);
  }
}

/** Send one Floor action. Throws FloorRequestError with the server's plain-language message. */
export async function floorAction<T = { ok: true }>(action: FloorAction): Promise<T> {
  const res = await fetch("/api/floor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new FloorRequestError(body.error ?? "Something went wrong.", res.status, body.field);
  return body as T;
}

/**
 * Floor actions need an account. Guests get the sign-in sheet; on a server without accounts,
 * a toast explains why nothing happened.
 */
export function useFloorGate() {
  const { me, openAuth } = useAccount();
  const toast = useToast();
  return useCallback(
    (reason: string) => {
      if (me?.user) return true;
      if (me && !me.accountsAvailable) {
        toast("Posting, comments and reactions need accounts, which aren't set up on this server.");
        return false;
      }
      openAuth(reason);
      return false;
    },
    [me, openAuth, toast],
  );
}
