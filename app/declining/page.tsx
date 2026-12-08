import type { Metadata } from "next";
import { MoversPage } from "@/components/movers/movers-page";

export const metadata: Metadata = { title: "Declining: today's biggest losers", description: "The day's biggest stock losers, with risk flags and what drove each drop." };

export default function DecliningPage({ searchParams }: PageProps<"/declining">) {
  return <MoversPage direction="down" searchParams={searchParams} />;
}
