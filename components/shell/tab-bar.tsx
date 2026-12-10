"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { motionTiming } from "@/config/theme";
import { usePathname } from "next/navigation";
import { PixelIcon, type PixelIconName } from "@/components/icons/pixel";
import { cn } from "@/lib/utils/cn";

const TABS: { href: string; label: string; icon: PixelIconName; match: (p: string) => boolean; badge?: number; tone?: "magenta" }[] = [
  { href: "/", label: "News", icon: "news", match: (p) => p === "/" || p.startsWith("/hotspots") || p.startsWith("/database") || p.startsWith("/events") || p.startsWith("/stories") },
  { href: "/booming", label: "Booming", icon: "booming", match: (p) => p.startsWith("/booming") },
  { href: "/declining", label: "Declining", icon: "declining", match: (p) => p.startsWith("/declining") },
  { href: "/social", label: "Social", icon: "social", match: (p) => p.startsWith("/social") || p.startsWith("/u/") || p.startsWith("/posts"), badge: 3, tone: "magenta" },
  { href: "/profile", label: "Profile", icon: "profile", match: (p) => p.startsWith("/profile") || p.startsWith("/settings"), badge: 1 },
];

/** Five-tab bar: fixed to the bottom on phones, a floating dock on desktop. */
export function TabBar() {
  return <TabBarView pathname={usePathname()} />;
}

/**
 * The bar with no active tab: the Suspense fallback while a page with an unknown dynamic param
 * (a new post or profile) resolves its pathname.
 */
export function TabBarView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 border-t border-gridline bg-void/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm",
        "md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[min(640px,calc(100vw-2rem))] md:-translate-x-1/2 md:rounded-sheet md:border md:bg-glass/95 md:pb-0",
      )}
    >
      <ul className="flex h-[var(--tabbar-h)] items-stretch">
        {TABS.map((t) => {
          const active = pathname !== null && t.match(pathname);
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press relative flex h-full flex-col items-center justify-center gap-1 text-xs font-medium",
                  active ? "text-ice" : "text-steel hover:text-ice",
                )}
              >
                <span className="relative">
                  <PixelIcon name={t.icon} size={24} />
                  {t.badge ? (
                    <span
                      className={cn(
                        "absolute -right-2.5 -top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] font-bold leading-4 text-void",
                        t.tone === "magenta" ? "bg-magenta" : "bg-signal",
                      )}
                    >
                      {t.badge}
                      <span className="sr-only"> new</span>
                    </span>
                  ) : null}
                </span>
                {t.label}
                {active ? (
                  <motion.span layoutId="tab-underline" transition={motionTiming.spring} aria-hidden="true" className="absolute bottom-1 h-0.5 w-7 rounded-full bg-signal shadow-glow" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
