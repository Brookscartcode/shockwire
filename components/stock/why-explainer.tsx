"use client";

import { useState } from "react";
import { useUpgrade } from "@/lib/client/billing";
import { Button } from "@/components/ui/button";

/** The "Why it's moving" explainer, metered on the free plan (BUILD_PROMPT 9.2). */
export function WhyExplainer({ symbol }: { symbol: string }) {
  const { openUpgrade } = useUpgrade();
  const [state, setState] = useState<{ status: "idle" | "loading" | "done" | "locked" | "error"; text?: string; left?: number | null }>({ status: "idle" });
  const load = async () => {
    setState({ status: "loading" });
    try {
      const r = await fetch("/api/explain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol }) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 402) {
        setState({ status: "locked", text: body.error });
        openUpgrade("explainers");
        return;
      }
      if (!r.ok) throw new Error(body.error);
      setState({ status: "done", text: body.explainer?.summary ?? "", left: body.limit === null ? null : body.limit - body.used });
    } catch {
      setState({ status: "error", text: "The explainer didn't load. Try again." });
    }
  };
  if (state.status === "done") {
    return (
      <div aria-live="polite">
        <p className="text-steel">{state.text}</p>
        {state.left !== null && state.left !== undefined ? (
          <p className="mt-1 text-xs text-steel">
            {state.left} free {state.left === 1 ? "explainer" : "explainers"} left today.
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div aria-live="polite" className="space-y-2">
      {state.text ? <p className="text-sm text-steel">{state.text}</p> : null}
      {state.status === "locked" ? (
        <Button size="sm" variant="upgrade" onClick={() => openUpgrade("explainers")}>
          See plans
        </Button>
      ) : (
        <Button size="sm" variant="secondary" disabled={state.status === "loading"} onClick={load}>
          {state.status === "loading" ? "Loading…" : "Read the explainer"}
        </Button>
      )}
    </div>
  );
}
