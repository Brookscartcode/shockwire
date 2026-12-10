import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { categories, regions } from "@/config/feed";
import { getEvent, listEventSlugs } from "@/lib/data";
import { countryName } from "@/lib/utils/geo";
import { shortDate } from "@/lib/utils/format";
import { Chip } from "@/components/ui/chip";
import { DemoBadge, StatusBadge } from "@/components/ui/badges";
import { ImpactMeter } from "@/components/ui/impact-meter";
import { TimeAgo } from "@/components/ui/live";
import { Panel, SectionTitle } from "@/components/ui/panel";
import { ReactionChart } from "@/components/feed/reaction-chart";
import { ReactionTable } from "@/components/event/reaction-table";
import { ReportError } from "@/components/event/report-error";

export async function generateStaticParams() {
  return (await listEventSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getEvent(slug);
  if (!data) return { title: "Event not found" };
  return { title: data.event.title, description: data.event.whyItMatters };
}

const categoryLabel = Object.fromEntries(categories.map((c) => [c.id, c.label]));
const regionLabel = Object.fromEntries(regions.map((r) => [r.id, r.label]));

export default function EventPage({ params }: PageProps<"/events/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EventBody params={params} />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 pt-4 sm:px-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

async function EventBody({ params }: { params: PageProps<"/events/[slug]">["params"] }) {
  const { slug } = await params;
  const data = await getEvent(slug);
  if (!data) notFound();
  const { event, analog, analogChart, story, related, reactions, chart, now } = data;

  return (
    <article className="mx-auto max-w-3xl space-y-6 px-3 pt-4 sm:px-4">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-signal hover:underline">
        Back to the feed
      </Link>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Chip tone="signal">{categoryLabel[event.category]}</Chip>
          <Chip>{event.eventType}</Chip>
          <span className="text-steel">
            {event.countries.map(countryName).join(", ") || regionLabel[event.region]}
          </span>
          <TimeAgo iso={event.occurredAt} initialNow={now} className="text-steel" />
          <StatusBadge status={event.status} confirmed={event.baseStatus === "confirmed"} />
          <DemoBadge />
        </div>
        <h1 className="headline-event">{event.title}</h1>
        <p className="measure text-lg leading-snug">{event.summary}</p>
        <p className="measure text-steel">
          <span className="font-semibold text-ice">Why it matters for markets: </span>
          {event.whyItMatters}
        </p>
        {event.humanImpactNote ? <p className="measure text-sm text-steel">{event.humanImpactNote}</p> : null}
        <ImpactMeter predicted={event.severityPredicted} measured={event.severityMeasured} />
      </header>

      {chart ? (
        <Panel className="p-4">
          <ReactionChart {...chart} movePct={event.tickers[0]?.movePct ?? 0} analog={analogChart} />
        </Panel>
      ) : null}

      <section aria-labelledby="reactions" className="space-y-3">
        <SectionTitle id="reactions">Measured reactions</SectionTitle>
        <ReactionTable rows={reactions} />
        <p className="text-xs text-steel">
          Baseline is the last close before the event. &ldquo;vs S&amp;P&rdquo; subtracts the S&amp;P 500&apos;s move over the
          same window. Windows that haven&apos;t finished yet show as pending.{" "}
          <Link href="/methodology" className="text-signal underline underline-offset-2">How we measure</Link>
        </p>
      </section>

      {analog ? (
        <section aria-labelledby="analog">
          <SectionTitle id="analog" className="mb-2">Last time this happened</SectionTitle>
          <Link href={`/events/${analog.slug}`} className="block rounded-panel border border-gridline bg-glass p-4 hover:bg-glass-raised">
            <span className="text-xs text-steel">{shortDate(analog.occurredAt)}</span>
            <span className="mt-1 block font-semibold">{analog.title.replace(/^Sample archive:\s*/, "")}</span>
            <span className="mt-1 block text-sm text-steel">{analog.whyItMatters}</span>
          </Link>
        </section>
      ) : null}

      {story ? (
        <section aria-labelledby="story">
          <SectionTitle id="story" className="mb-2">Part of a story</SectionTitle>
          <Link href={`/stories/${story.slug}`} className="block rounded-panel border border-gridline bg-glass p-4 hover:bg-glass-raised">
            <span className="block font-semibold">{story.title}</span>
            <span className="block text-sm text-steel">{story.summary}</span>
          </Link>
        </section>
      ) : null}

      {related.length ? (
        <section aria-labelledby="related">
          <SectionTitle id="related" className="mb-2">Related events</SectionTitle>
          <ul className="hairline border-y border-gridline">
            {related.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.slug}`} className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-signal">
                  <span className="text-sm">{e.title}</span>
                  <TimeAgo iso={e.occurredAt} initialNow={now} className="shrink-0 text-xs text-steel" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="sources">
        <SectionTitle id="sources" className="mb-2">Sources ({event.sources.length})</SectionTitle>
        <ul className="space-y-1 text-sm">
          {event.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ice underline decoration-gridline underline-offset-2 hover:decoration-signal">
                {s.name}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-steel">Sample publishers. We link to sources and write original summaries; we never republish articles.</p>
      </section>

      <footer className="space-y-2 border-t border-gridline pt-4 text-xs text-steel">
        <p>Events overlap, and correlation isn&apos;t causation. Other news may have moved these prices too.</p>
        <p>Information only, not investment advice.</p>
        <ReportError />
      </footer>
    </article>
  );
}
