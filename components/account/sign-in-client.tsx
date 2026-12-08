"use client";

import { useSearchParams } from "next/navigation";
import { useAccount } from "@/lib/client/account";
import { ButtonLink } from "@/components/ui/button";
import { EmailSignIn } from "./email-sign-in";

const ERRORS: Record<string, string> = {
  expired: "That link has expired or was already used. Send yourself a new one.",
  invalid: "That link isn't valid. Send yourself a new one.",
  unavailable: "Accounts aren't switched on for this server yet.",
};

export function SignInClient() {
  const params = useSearchParams();
  const { me } = useAccount();
  const error = ERRORS[params.get("error") ?? ""];
  const next = params.get("next");
  const safeNext = next && /^\/(?!\/)/.test(next) ? next : "/";

  if (me?.user) {
    return (
      <div className="space-y-3">
        <p>
          You&apos;re signed in as <span className="break-all text-signal">{me.user.email}</span>.
        </p>
        <ButtonLink href={safeNext} className="w-full">
          Continue
        </ButtonLink>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-panel border border-amber/50 p-3 text-sm text-amber">
          {error}
        </p>
      ) : null}
      {me && !me.accountsAvailable ? <p className="text-sm text-steel">Accounts aren&apos;t switched on for this server yet.</p> : <EmailSignIn next={safeNext} autoFocus />}
    </div>
  );
}
