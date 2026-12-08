import type { Metadata } from "next";
import { MoversPage } from "@/components/movers/movers-page";

export const metadata: Metadata = { title: "Booming: today's biggest gainers", description: "The day's biggest stock gainers with the news behind each move." };

export default function BoomingPage({ searchParams }: PageProps<"/booming">) {
  return <MoversPage direction="up" searchParams={searchParams} />;
}
