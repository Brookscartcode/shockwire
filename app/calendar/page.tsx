import type { Metadata } from "next";
import { getCalendar } from "@/lib/data";
import { NewsHeader } from "@/components/feed/news-header";
import { CalendarClient } from "@/components/calendar/calendar-client";

export const metadata: Metadata = {
  title: "Market calendar: expected moves and measured reactions",
  description: "Earnings and economic releases with the move the market expects, then the move it made.",
};

export default async function CalendarPage() {
  const { items, now } = await getCalendar();
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">Market calendar</h1>
      <NewsHeader current="calendar" />
      <CalendarClient items={items} now={now} />
    </div>
  );
}
