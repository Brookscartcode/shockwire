import type { AdPlacement } from "@/config/ads";

/**
 * Sample ad campaigns and affiliate partners. All fictional, all marked sample, and the partners are
 * switched off: affiliate links stay off until a real partner is signed (BUILD_PROMPT 9.4).
 */
export interface SampleCampaign {
  id: string;
  name: string;
  advertiser: string;
  headline: string;
  body: string;
  cta: string;
  url: string;
  placements: AdPlacement[];
  tabs: string[];
  categories: string[];
  countries: string[];
  dailyCapPerViewer: number;
  weight: number;
}

export const sampleCampaigns: SampleCampaign[] = [
  {
    id: "5a3a0000-0000-4000-8000-000000000001",
    name: "Ledgerline launch",
    advertiser: "Ledgerline (sample)",
    headline: "Track every trade's thesis in one journal",
    body: "A trading journal that imports fills and asks you why. Free for 30 days.",
    cta: "Try Ledgerline",
    url: "https://example.com/ledgerline",
    placements: ["feed", "briefing"],
    tabs: [],
    categories: [],
    countries: [],
    dailyCapPerViewer: 3,
    weight: 2,
  },
  {
    id: "5a3a0000-0000-4000-8000-000000000002",
    name: "Quantbook energy",
    advertiser: "Quantbook Press (sample)",
    headline: "The oil shock playbook, in 140 pages",
    body: "Fifty years of supply shocks and what prices did next.",
    cta: "Read a chapter",
    url: "https://example.com/quantbook",
    placements: ["feed", "movers"],
    tabs: [],
    categories: ["energy", "commodities"],
    countries: [],
    dailyCapPerViewer: 2,
    weight: 1,
  },
  {
    id: "5a3a0000-0000-4000-8000-000000000003",
    name: "Chartroom movers",
    advertiser: "Chartroom (sample)",
    headline: "Scan 8,000 stocks for gaps before the open",
    body: "",
    cta: "Open Chartroom",
    url: "https://example.com/chartroom",
    placements: ["movers"],
    tabs: ["booming", "declining"],
    categories: [],
    countries: [],
    dailyCapPerViewer: 3,
    weight: 1,
  },
];

export interface SamplePartner {
  id: string;
  name: string;
  kind: "broker" | "tool" | "book" | "course";
  url: string;
  placements: ("onboarding" | "stock")[];
  blurb: string;
}

export const samplePartners: SamplePartner[] = [
  { id: "tradewell", name: "Tradewell (sample)", kind: "broker", url: "https://example.com/tradewell", placements: ["onboarding", "stock"], blurb: "Commission-free stocks and options." },
  { id: "northpine", name: "Northpine Securities (sample)", kind: "broker", url: "https://example.com/northpine", placements: ["onboarding", "stock"], blurb: "Long-term investing accounts." },
];
