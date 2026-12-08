import type { Metadata } from "next";
import { Suspense } from "react";
import { marketData } from "@/lib/providers";
import { OnboardingClient } from "@/components/onboarding/onboarding-client";

export const metadata: Metadata = { title: "Set up your feed", robots: { index: false } };

async function tickerOptions() {
  "use cache";
  const all = await marketData().listTickers();
  return all.map((t) => ({ symbol: t.symbol, name: t.name }));
}

export default async function OnboardingPage() {
  const tickers = await tickerOptions();
  return (
    <div className="mx-auto max-w-xl px-4 pt-6">
      <Suspense fallback={<div className="h-96" />}>
        <OnboardingClient tickers={tickers} />
      </Suspense>
    </div>
  );
}
