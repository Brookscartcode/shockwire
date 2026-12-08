import type { Metadata } from "next";
import { SettingsClient } from "@/components/settings/settings-client";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl px-3 pt-4 sm:px-4">
      <h1 className="mb-4 font-display text-2xl font-bold">Settings</h1>
      <SettingsClient />
    </div>
  );
}
