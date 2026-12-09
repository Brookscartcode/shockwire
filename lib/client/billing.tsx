"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { BillingInterval, PaidPlanId, PlanId } from "@/config/plans";
import type { BillingStatus } from "@/lib/billing";
import { paywallReasons, type PaywallReason } from "@/lib/billing/entitlements";
import { useAccount } from "@/lib/client/account";
import { useToast } from "@/components/ui/toast";
import { UpgradeSheet } from "@/components/shell/upgrade-sheet";

export const BILLING_KEY = ["billing-status"];

export function useBillingStatus(enabled = true) {
  return useQuery({
    queryKey: BILLING_KEY,
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<BillingStatus> => {
      const r = await fetch("/api/billing/status", { cache: "no-store" });
      if (!r.ok) throw new Error("billing status");
      return r.json();
    },
  });
}

/** The viewer's plan as the client knows it. The server re-checks every paid feature. */
export function usePlan(): PlanId {
  const { me } = useAccount();
  return me?.user?.plan ?? "free";
}

/** Sends the signed-in user to checkout, or asks a guest to sign up first. */
export function useCheckout() {
  const { me, openAuth } = useAccount();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const start = useCallback(
    async (plan: PaidPlanId, interval: BillingInterval) => {
      // Until the account is known, don't guess: a signed-in user must not be sent to sign in.
      if (!me) return;
      if (!me.accountsAvailable) return toast("Subscriptions aren't open on this server yet.");
      if (!me.user) return openAuth("Create a free account first. Your trial starts at checkout.");
      setBusy(true);
      try {
        const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan, interval }) });
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !body.url) throw new Error(body.error ?? "Checkout didn't open. Nothing was charged.");
        window.location.assign(body.url);
      } catch (e) {
        toast((e as Error).message);
        setBusy(false);
      }
    },
    [me, openAuth, toast],
  );
  return { start, busy: busy || !me };
}

export function usePortal() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const open = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/billing/portal", { method: "POST" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.url) throw new Error(body.error ?? "The billing portal didn't open.");
      window.location.assign(body.url);
    } catch (e) {
      toast((e as Error).message);
      setBusy(false);
    }
  }, [toast]);
  return { open, busy };
}

interface UpgradeCtx {
  /** Opens the upgrade sheet for a paywall moment, or with a custom reason. */
  openUpgrade: (reason?: PaywallReason | string) => void;
}
const Ctx = createContext<UpgradeCtx>({ openUpgrade: () => {} });

export function UpgradeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; reason?: string }>({ open: false });
  const qc = useQueryClient();
  const openUpgrade = useCallback(
    (reason?: string) => {
      qc.invalidateQueries({ queryKey: BILLING_KEY });
      setState({ open: true, reason: reason && reason in paywallReasons ? paywallReasons[reason as PaywallReason] : reason });
    },
    [qc],
  );
  return (
    <Ctx.Provider value={{ openUpgrade }}>
      {children}
      <UpgradeSheet open={state.open} onOpenChange={(open) => setState((s) => ({ ...s, open }))} reason={state.reason} />
    </Ctx.Provider>
  );
}

export const useUpgrade = () => useContext(Ctx);
