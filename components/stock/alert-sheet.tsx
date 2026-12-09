"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { useUpgrade } from "@/lib/client/billing";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

/** Price and event alerts for one ticker. Limits are enforced on the server; 402 opens the upgrade sheet. */
export function AlertSheet({ symbol, price, open, onOpenChange }: { symbol: string; price: number; open: boolean; onOpenChange: (o: boolean) => void }) {
  const id = useId();
  const toast = useToast();
  const qc = useQueryClient();
  const { openUpgrade } = useUpgrade();
  const [kind, setKind] = useState<"price" | "event">("price");
  const [condition, setCondition] = useState<"above" | "below">("above");
  const [threshold, setThreshold] = useState(() => (Math.round(price * 1.05 * 100) / 100).toString());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(kind === "price" ? { kind, symbol, condition, threshold: Number(threshold) } : { kind, symbol }),
      });
      const body = await r.json().catch(() => ({}));
      if (r.status === 402) {
        onOpenChange(false);
        openUpgrade(body.paywall ?? "priceAlerts");
        return;
      }
      if (!r.ok) throw new Error(body.error ?? "The alert wasn't saved.");
      qc.invalidateQueries({ queryKey: ["alerts"] });
      toast(`Alert set. ${body.used} of ${body.limit} ${kind} alerts used.`);
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Alert me about ${symbol}`} description="We'll notify you once notifications arrive. Manage alerts in Settings.">
      <form onSubmit={submit} className="space-y-4 px-5 py-4" noValidate>
        <Segmented
          label="Alert type"
          value={kind}
          onChange={setKind}
          className="w-full"
          options={[
            { value: "price", label: "Price" },
            { value: "event", label: "News event" },
          ]}
        />
        {kind === "price" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Segmented
              label="When the price"
              value={condition}
              onChange={setCondition}
              className="self-end"
              options={[
                { value: "above", label: "Rises above" },
                { value: "below", label: "Falls below" },
              ]}
            />
            <Field id={`${id}-t`} label="Price">
              <input id={`${id}-t`} type="number" inputMode="decimal" min="0" step="0.01" value={threshold} onChange={(e) => setThreshold(e.target.value)} className={inputClass} />
            </Field>
          </div>
        ) : (
          <p className="text-sm text-steel">Get told when a world event touches {symbol}. Event alerts come with Pro.</p>
        )}
        {error ? (
          <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Saving…" : "Save alert"}
        </Button>
      </form>
    </Sheet>
  );
}
