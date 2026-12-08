import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { categories } from "@/config/feed";
import { getStory, listStorySlugs } from "@/lib/data";
import { shortDate } from "@/lib/utils/format";
import { Chip } from "@/components/ui/chip";
import { DemoBadge, StatusBadge } from "@/components/ui/badges";
import { ImpactMeter } from "@/components/ui/impact-meter";
import { Move } from "@/components/ui/move";
import { Panel, SectionTitle } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { LiveMove, LivePrice, LiveQuotesProvider } from "@/components/ui/live-quotes";
import { FollowStory } from "@/components/story/follow-story";

export async function generateStaticParams() {
  return (await listStorySlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/stories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStory(slug);
  if (!data) return { title: "Story not found" };
  return { title: data.story.title, description: data.story.summary };
}

const categoryLabel = Object.fromEntries(categories.map((c) => [c.id, c.label]));

export default function StoryPage({ params }: PageProps<"/stories/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl space-y-4 px-3 pt-4 sm:px-4" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <StoryBody params={params} />
    </Suspense>
  );
}

async function StoryBody({ params }: { params: PageProps<"/stories/[slug]">["params"] }) {
  const { slug } = await params;
  const data = await getStory(slug);
  if (!data) notFound();
  const { story, events, hotspot, quotes } = data;
  const latest = events[0];

  return (
    <article className="mx-auto max-w-3xl space-y-6 px-3 pt-4 sm:px-4">
      <Link href="/hotspots" className="inline-flex min-h-11 items-center text-sm text-signal hover:underline">
        All hotspots and stories
      </Link>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-steel">
          <Chip tone="signal">Developing story</Chip>
          {hotspot ? <span>{hotspot.name}</span> : null}
          <span>
            {events.length} {events.length === 1 ? "event" : "events"}
          </span>
          <DemoBadge />
        </div>
        <h1 className="headline-event">{story.title}</h1>
        <p className="measure text-lg">{story.summary}</p>
        <FollowStory storyId={story.id} />
      </header>

      {quotes.length ? (
        <section aria-labelledby="assets">
          <SectionTitle id="assets" className="mb-2">
            Assets to watch
          </SectionTitle>
          <LiveQuotesProvider symbols={quotes.map((q) => q.symbol)}>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {quotes.map((q) => (
                <li key={q.symbol}>
                  <Link href={`/stocks/${q.symbol}`} className="block rounded-panel border border-gridline bg-glass p-3 hover:bg-glass-raised">
                    <span className="readout block text-xl leading-none">{q.symbol}</span>
                    <LivePrice symbol={q.symbol} price={q.price} className="mt-1 block text-sm" />
                    <LiveMove symbol={q.symbol} changePct={q.changePct} className="text-xs" />
                  </Link>
                </li>
              ))}
            </ul>
          </LiveQuotesProvider>
        </section>
      ) : null}

      <section aria-labelledby="timeline">
        <SectionTitle id="timeline" className="mb-2">
          Timeline
        </SectionTitle>
        {events.length === 0 ? (
          <p className="text-steel">No events in this story yet.</p>
        ) : (
          <ol className="relative space-y-3 border-l border-gridline pl-4">
            {events.map((e) => {
              const top = [...e.tickers].sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct))[0];
              return (
                <li key={e.id} className="relative">
                  <span aria-hidden="true" className={`absolute -left-[21px] top-4 size-2.5 ${e === latest ? "bg-signal" : "bg-gridline"}`} />
                  <Panel className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-steel">
                      <time dateTime={e.occurredAt}>{shortDate(e.occurredAt)}</time>
                      <Chip>{categoryLabel[e.category] ?? e.category}</Chip>
                      <StatusBadge status={e.status} />
                    </div>
                    <Link href={`/events/${e.slug}`} className="mt-1 block font-semibold hover:text-signal">
                      {e.title.replace(/^Sample archive:\s*/, "")}
                    </Link>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <ImpactMeter predicted={e.severityPredicted} measured={e.severityMeasured} size="sm" />
                      {top ? (
                        <span className="flex items-baseline gap-2 text-sm">
                          <span className="readout text-lg">{top.symbol}</span>
                          <Move value={top.movePct} digits={1} />
                        </span>
                      ) : null}
                    </div>
                  </Panel>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <p className="text-xs text-steel">Events overlap, and correlation isn&apos;t causation. Sample data: these events are not real news.</p>
    </article>
  );
}
