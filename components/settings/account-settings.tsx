"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { notificationDefaults } from "@/config/notifications";
import type { AccountUser, MeResponse } from "@/lib/account/schema";
import { postAction, useAccount } from "@/lib/client/account";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

type Prefs = AccountUser["prefs"];

/** Notification preferences, saved to the account. Guests see the defaults and a sign-in prompt. */
export function NotificationSettings({ Toggle }: { Toggle: (p: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => React.ReactNode }) {
  const { me, openAuth } = useAccount();
  const qc = useQueryClient();
  const toast = useToast();
  const timeId = useId();
  const user = me?.user;

  if (!user) {
    return (
      <div className="space-y-3 py-3">
        <p className="text-sm text-steel">
          Defaults: at most {notificationDefaults.maxPushPerDay} pushes a day, quiet hours {notificationDefaults.quietHours.start} to{" "}
          {notificationDefaults.quietHours.end}, Daily Briefing at {notificationDefaults.briefingTime} Eastern. Sign in to choose what you get.
        </p>
        {me?.accountsAvailable ? (
          <Button variant="secondary" size="sm" onClick={() => openAuth("Create a free account to choose your alerts.")}>
            Sign in to set alerts
          </Button>
        ) : null}
      </div>
    );
  }

  const save = async (patch: Partial<Prefs>) => {
    const prev = qc.getQueryData<MeResponse>(["me"]);
    qc.setQueryData<MeResponse>(["me"], (old) => (old?.user ? { ...old, user: { ...old.user, prefs: { ...old.user.prefs, ...patch } } } : old));
    try {
      await postAction({ type: "prefs", ...patch });
    } catch (e) {
      qc.setQueryData(["me"], prev);
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <Toggle label="Impact 4 and 5 events" hint="The big ones, anywhere in the world." checked={user.prefs.highImpact} onChange={(v) => save({ highImpact: v })} />
      <Toggle label="Events touching my watchlist" checked={user.prefs.watchlistEvents} onChange={(v) => save({ watchlistEvents: v })} />
      <Toggle label="Followed story updates" checked={user.prefs.storyUpdates} onChange={(v) => save({ storyUpdates: v })} />
      <Toggle label="Daily Briefing" hint="Three events, three movers, one lesson." checked={user.prefs.dailyBriefing} onChange={(v) => save({ dailyBriefing: v })} />
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <label htmlFor={timeId} className="text-sm font-medium">
          Briefing time (Eastern)
        </label>
        <input
          id={timeId}
          type="time"
          value={user.prefs.briefingTime}
          onChange={(e) => e.target.value && save({ briefingTime: e.target.value })}
          className="min-h-11 rounded-panel border border-gridline bg-glass px-2 text-ice"
        />
      </div>
      <div className="flex flex-wrap gap-2 py-2">
        <ButtonLink href="/notifications" variant="secondary" size="sm">
          Open notifications
        </ButtonLink>
        <ButtonLink href="/briefing" variant="ghost" size="sm">
          Today&apos;s briefing
        </ButtonLink>
      </div>
      <p className="py-3 text-xs text-steel">
        At most {user.prefs.dailyPushCap} pushes a day, never in quiet hours. Turn on push from Notifications. On iPhone, add the app to your Home
        Screen to get push alerts.
      </p>
    </>
  );
}

/** Account: who you're signed in as, data export, sign out, delete. */
export function AccountSection() {
  const { me, openAuth, signOut } = useAccount();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmId = useId();
  const user = me?.user;

  if (!user) {
    return (
      <div className="space-y-3 py-3">
        <p className="text-sm text-steel">You&apos;re browsing as a guest. Your watchlist, saves and votes stay on this device.</p>
        {me?.accountsAvailable ? <Button onClick={() => openAuth()}>Sign in or create an account</Button> : null}
      </div>
    );
  }

  const del = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/me/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: typed }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete the account.");
      await signOut();
      setConfirmOpen(false);
      toast("Your account and everything in it is deleted.");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 py-3">
      <p className="text-sm">
        Signed in as <span className="break-all text-signal">{user.email}</span>
        {user.handle ? <span className="text-steel"> · @{user.handle}</span> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => signOut().then(() => toast("Signed out"))}>
          Sign out
        </Button>
        <a href="/api/me/export" download className="inline-flex min-h-11 items-center rounded-panel border border-gridline px-3 text-sm hover:bg-glass-raised">
          Download my data
        </a>
        <Button variant="ghost" size="sm" className="text-amber" onClick={() => setConfirmOpen(true)}>
          Delete account
        </Button>
      </div>

      <Sheet open={confirmOpen} onOpenChange={setConfirmOpen} title="Delete your account?" description="This removes your profile, watchlist, saves, follows and votes. It can't be undone.">
        <div className="space-y-3 pb-4">
          <label htmlFor={confirmId} className="block text-sm">
            Type <span className="readout text-lg text-amber">DELETE</span> to confirm
          </label>
          <input
            id={confirmId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="min-h-12 w-full rounded-panel border border-steel bg-glass px-3 text-ice"
          />
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmOpen(false)}>
              Keep my account
            </Button>
            <Button className="flex-1" disabled={typed !== "DELETE" || busy} onClick={del}>
              {busy ? "Deleting…" : "Delete forever"}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
