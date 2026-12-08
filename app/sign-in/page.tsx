import type { Metadata } from "next";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { SignInClient } from "@/components/account/sign-in-client";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-md px-4 pt-10">
      <h1 className="font-display text-3xl font-bold leading-tight">Sign in to {brand.name}</h1>
      <p className="mt-2 text-steel">One link, no password. New here? That same link creates your free account.</p>
      <div className="mt-6 rounded-panel border border-gridline bg-glass p-4">
        <Suspense fallback={<div className="h-40" />}>
          <SignInClient />
        </Suspense>
      </div>
    </div>
  );
}
