"use client";

import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/icons/pixel";
import { Sheet } from "@/components/ui/sheet";
import { Logo } from "./logo";
import { SearchSheet } from "./search-sheet";
import { UpgradeSheet } from "./upgrade-sheet";
import { ButtonLink } from "@/components/ui/button";
import Link from "next/link";
import { useAccount } from "@/lib/client/account";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { usePlan } from "@/lib/client/billing";

const iconBtn =
  "inline-flex size-11 items-center justify-center rounded-panel text-steel hover:bg-glass-raised hover:text-ice";

export function TopBar() {
  const [search, setSearch] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  // Paid members manage their plan in Settings; the nudge is for free accounts and guests.
  const paid = usePlan() !== "free";

  // "/" opens search from anywhere (except while typing); ⌘K / Ctrl+K opens it even from a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((o) => !o);
        return;
      }
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-[var(--topbar-h)] items-center justify-between gap-2 border-b border-gridline bg-void/95 px-3 backdrop-blur-sm sm:px-5">
      <Logo />
      <div className="flex items-center gap-1">
        <button type="button" className={iconBtn} onClick={() => setSearch(true)} aria-label="Search (press / or ⌘K)">
          <PixelIcon name="search" size={20} />
        </button>
        <button type="button" className={`${iconBtn} relative`} onClick={() => setAlerts(true)} aria-label="Notifications, 2 new">
          <PixelIcon name="bell" size={20} />
          <span aria-hidden="true" className="absolute right-2.5 top-2.5 size-2 rounded-full bg-signal live-dot" />
        </button>
        {paid ? null : (
          <button
            type="button"
            onClick={() => setUpgrade(true)}
            className="ml-1 inline-flex min-h-11 items-center rounded-full px-1"
          >
            <span className="rounded-full border border-violet px-3 py-1 text-sm font-semibold text-violet hover:bg-violet hover:text-void">
              Upgrade
            </span>
          </button>
        )}
        <AccountButton />
      </div>
      <SearchSheet open={search} onOpenChange={setSearch} />
      <UpgradeSheet open={upgrade} onOpenChange={setUpgrade} />
      <Sheet open={alerts} onOpenChange={setAlerts} title="Notifications" description="Sample alerts. Sign-in and real alerts arrive soon.">
        <ul className="hairline pb-4">
          {[
            { t: "An event touching your watchlist: XLE is up after a Gulf terminal strike.", k: "Watchlist" },
            { t: "@tapequeen reacted Called it to your post.", k: "Social" },
            { t: "Your Daily Briefing is ready: three events, three movers and one lesson.", k: "Briefing" },
          ].map((n) => (
            <li key={n.t} className="py-3">
              <p className="text-xs text-steel">{n.k}</p>
              <p className="text-sm">{n.t}</p>
            </li>
          ))}
        </ul>
        <ButtonLink href="/settings" variant="secondary" className="mb-4 w-full">
          Notification settings
        </ButtonLink>
      </Sheet>
    </header>
  );
}

/** Desktop only: the Profile tab covers this on phones. */
function AccountButton() {
  const { me, openAuth } = useAccount();
  if (!me?.accountsAvailable) return null;
  if (me.user) {
    return (
      <Link href="/profile" aria-label={`Your profile, @${me.user.handle ?? "new player"}`} className="ml-1 hidden size-11 items-center justify-center rounded-panel hover:bg-glass-raised md:inline-flex">
        <PixelAvatar seed={me.user.avatarSeed} size={28} />
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => openAuth()} className="ml-1 hidden min-h-11 items-center px-2 text-sm font-semibold text-signal hover:underline md:inline-flex">
      Sign in
    </button>
  );
}
