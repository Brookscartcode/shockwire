"use client";

import { useId, useState } from "react";
import { brand } from "@/config/brand";
import { auth as authConfig } from "@/config/auth";
import { Button } from "@/components/ui/button";

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; email: string; devLink?: string } | { kind: "error"; message: string };

/** Magic-link sign-in. The same form signs up new people: there's no password to forget. */
export function EmailSignIn({ next, autoFocus }: { next?: string; autoFocus?: boolean }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const id = useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, next: next ?? (typeof window !== "undefined" ? window.location.pathname : "/") }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; devLink?: string };
      if (!res.ok) throw new Error(body.error ?? "We couldn't send the link. Try again.");
      setStatus({ kind: "sent", email, devLink: body.devLink });
    } catch (err) {
      setStatus({ kind: "error", message: (err as Error).message });
    }
  };

  if (status.kind === "sent") {
    return (
      <div className="space-y-3" role="status">
        <p className="font-display text-xl font-bold">Check your email</p>
        <p className="text-steel">
          We sent a sign-in link to <span className="text-ice">{status.email}</span>. It works once and expires in{" "}
          {authConfig.magicLinkMinutes} minutes.
        </p>
        {status.devLink ? (
          <div className="rounded-panel border border-amber/50 bg-glass p-3">
            <p className="text-sm text-amber">Development mode: email isn&apos;t connected, so here&apos;s your link.</p>
            <a href={status.devLink} className="mt-2 inline-block text-sm font-semibold text-signal underline underline-offset-4">
              Open sign-in link
            </a>
          </div>
        ) : null}
        <button type="button" onClick={() => setStatus({ kind: "idle" })} className="min-h-11 text-sm text-steel hover:text-ice">
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-semibold">
          Email
        </label>
        <input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          autoFocus={autoFocus}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-invalid={status.kind === "error"}
          aria-describedby={status.kind === "error" ? `${id}-err` : undefined}
          className="min-h-12 w-full rounded-panel border border-steel bg-glass px-4 text-ice placeholder:text-steel focus:border-signal"
        />
        {status.kind === "error" ? (
          <p id={`${id}-err`} className="mt-1 text-sm text-amber">
            {status.message}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={status.kind === "sending" || !email}>
        {status.kind === "sending" ? "Sending link…" : "Email me a sign-in link"}
      </Button>
      <p className="text-xs text-steel">
        {brand.name} is for people {authConfig.minimumAge} and older. Information
        and education only, not investment advice.
      </p>
    </form>
  );
}
