"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { plans } from "@/config/plans";
import { useAccount } from "@/lib/client/account";
import { BILLING_KEY, useBillingStatus } from "@/lib/client/billing";
import { ButtonLink } from "@/components/ui/button";

/** After checkout: wait for the webhook to land (usually seconds), then say what changed. */
export function SuccessClient() {
  const qc = useQueryClient();
  const { refresh } = useAccount();
  const status = useBillingStatus();
  const plan = status.data?.plan ?? "free";
  const ready = plan !== "free";
  useEffect(() => {
    if (ready) {
      refresh();
      return;
    }
    const t = setInterval(() => qc.invalidateQueries({ queryKey: BILLING_KEY }), 2000);
    return () => clearInterval(t);
  }, [ready, qc, refresh]);
  const sub = status.data?.subscription;
  return (
    <div className="synth-grid rounded-panel border border-violet/60 p-6 text-center" aria-live="polite">
      {ready ? (
        <>
          <p className="readout text-lg text-violet">Player upgraded</p>
          <h1 className="mt-1 font-display text-3xl font-bold">You&apos;re on {plans[plan].name}</h1>
          <p className="mt-2 text-steel">
            {sub?.status === "trialing" && sub.trialEnd
              ? `Your free trial runs until ${new Date(sub.trialEnd).toLocaleDateString("en-US", { month: "long", day: "numeric" })}. Cancel anytime in Settings.`
              : "Thanks for supporting SHOCKWIRE. Manage your plan anytime in Settings."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <ButtonLink href="/" variant="upgrade">
              Back to the feed
            </ButtonLink>
            <ButtonLink href="/database" variant="secondary">
              Open the full archive
            </ButtonLink>
          </div>
        </>
      ) : (
        <>
          <h1 className="font-display text-2xl font-bold">Confirming your plan…</h1>
          <p className="mt-2 text-steel">This usually takes a few seconds.</p>
        </>
      )}
    </div>
  );
}
