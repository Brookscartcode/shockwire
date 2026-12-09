import type { Metadata } from "next";
import { SuccessClient } from "@/components/billing/success-client";

export const metadata: Metadata = { title: "Welcome aboard", robots: { index: false } };

export default function BillingSuccessPage() {
  return (
    <div className="mx-auto max-w-md px-3 pt-8 pb-10 sm:px-4">
      <SuccessClient />
    </div>
  );
}
