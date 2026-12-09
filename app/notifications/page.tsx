import type { Metadata } from "next";
import { NotificationsClient } from "@/components/notifications/notifications-client";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-3 pt-6 sm:px-4">
      <h1 className="font-display text-3xl font-bold">Notifications</h1>
      <NotificationsClient />
    </div>
  );
}
