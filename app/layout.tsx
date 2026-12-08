import type { Metadata, Viewport } from "next";
import { Chakra_Petch, IBM_Plex_Sans, VT323 } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { brand } from "@/config/brand";
import { getTape, getWatchQuotes } from "@/lib/data";
import { defaultGuest, settingsBootScript } from "@/lib/settings";
import { Providers } from "@/components/shell/providers";
import { TopBar } from "@/components/shell/top-bar";
import { TickerTape } from "@/components/shell/ticker-tape";
import { TabBar, TabBarView } from "@/components/shell/tab-bar";
import { FxLayer } from "@/components/shell/fx-layer";
import { WatchlistRail } from "@/components/shell/watchlist-rail";
import { RightRail } from "@/components/shell/right-rail";
import { Skeleton } from "@/components/ui/skeleton";

const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-chakra", display: "swap" });
const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex", display: "swap" });
const vt323 = VT323({ subsets: ["latin"], weight: "400", variable: "--font-vt323", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${brand.displayName}: ${brand.promise}`, template: `%s | ${brand.displayName}` },
  description: brand.description,
  applicationName: brand.displayName,
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
};

async function Tape() {
  const items = await getTape();
  return <TickerTape initial={items} />;
}

async function LeftRail() {
  const initial = await getWatchQuotes(defaultGuest.watchlist);
  return <WatchlistRail initial={initial} />;
}

function RailSkeleton() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-10" />
      ))}
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-fx="subtle"
      data-motion="system"
      data-cb="off"
      suppressHydrationWarning
      className={`${chakra.variable} ${plex.variable} ${vt323.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: settingsBootScript }} />
      </head>
      <body className="antialiased">
        <a
          href="#main"
          className="sr-only z-[200] rounded-panel bg-signal px-4 py-2 text-void focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Skip to content
        </a>
        <Providers>
          <TopBar />
          <Suspense fallback={<div className="fixed inset-x-0 top-[var(--topbar-h)] z-40 h-[var(--tape-h)] border-b border-gridline bg-void" />}>
            <Tape />
          </Suspense>
          <div className="mx-auto grid min-h-dvh max-w-[1440px] grid-cols-1 pt-[var(--chrome-top)] md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[260px_minmax(0,1fr)_300px]">
            <aside aria-label="Watchlist" className="sticky top-[var(--chrome-top)] hidden h-[calc(100dvh-var(--chrome-top))] overflow-y-auto border-r border-gridline lg:block">
              <Suspense fallback={<RailSkeleton />}>
                <LeftRail />
              </Suspense>
            </aside>
            <main id="main" className="min-w-0 pb-[calc(var(--chrome-bottom)+16px)] md:pb-28">
              {children}
            </main>
            <aside aria-label="Live movers and developing stories" className="sticky top-[var(--chrome-top)] hidden h-[calc(100dvh-var(--chrome-top))] overflow-y-auto border-l border-gridline md:block">
              <Suspense fallback={<RailSkeleton />}>
                <RightRail />
              </Suspense>
            </aside>
          </div>
          <Suspense fallback={<TabBarView pathname={null} />}>
            <TabBar />
          </Suspense>
          <FxLayer />
        </Providers>
      </body>
    </html>
  );
}
