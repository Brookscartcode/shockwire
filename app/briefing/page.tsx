import type { Metadata } from "next";
import { BriefingClient } from "@/components/briefing/briefing-client";

export const metadata: Metadata = { title: "Daily Briefing", description: "Three events, three movers and one lesson, in about a minute." };

export default function BriefingPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-3 pt-6 sm:px-4">
      <h1 className="font-display text-3xl font-bold">Daily Briefing</h1>
      <BriefingClient />
    </div>
  );
}
