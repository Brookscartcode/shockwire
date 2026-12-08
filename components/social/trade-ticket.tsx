import Link from "next/link";
import { brand } from "@/config/brand";
import { emotionTags, reactions, type ReactionId } from "@/config/social";
import { rankName } from "@/config/xp";
import type { Post, UserProfile } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { formatPct, formatUsd, shortDate } from "@/lib/utils/format";
import { Chip } from "@/components/ui/chip";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { TimeAgo } from "@/components/ui/live";
import { PostActions } from "./post-actions";
import { PostMenu } from "./post-menu";
import { Poll } from "./poll";

const emotionLabel = Object.fromEntries(emotionTags.map((e) => [e.id, e.label]));
const verdictLabel: Record<string, string> = {
  skilled_win: "Skilled win",
  lucky_win: "Lucky win",
  unlucky_loss: "Unlucky loss",
  avoidable_loss: "Avoidable loss",
  breakeven: "Breakeven",
  too_early: "Too early to tell",
};

function Author({ user, createdAt, now, href }: { user: UserProfile; createdAt: string; now: number; href: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <PixelAvatar seed={user.avatar} size={36} />
      <div className="min-w-0 flex-1">
        <Link href={`/u/${user.handle}`} className="text-sm font-semibold text-magenta hover:underline">
          @{user.handle}
        </Link>
        <p className="text-xs text-steel">
          Level {user.level}, {rankName(user.level)}
        </p>
      </div>
      {href ? (
        <Link href={href} className="inline-flex min-h-11 items-center text-xs text-steel hover:text-ice hover:underline">
          <span className="sr-only">Open post from&nbsp;</span>
          <TimeAgo iso={createdAt} initialNow={now} />
        </Link>
      ) : (
        <TimeAgo iso={createdAt} initialNow={now} className="text-xs text-steel" />
      )}
    </div>
  );
}

function Cell({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="mt-0.5 tabular-nums">{children}</dd>
    </div>
  );
}

export interface PostViewer {
  reaction: ReactionId | null;
  pollVote: string | null;
  isOwn: boolean;
  /** False on servers without accounts: the Floor is read-only. */
  interactive: boolean;
}

const readOnlyViewer: PostViewer = { reaction: null, pollVote: null, isOwn: false, interactive: false };

const statusNote: Record<Exclude<Post["status"], "published">, string> = {
  review: "Only you can see this. It's waiting for a moderator.",
  blocked: "Only you can see this. It was blocked for breaking the Floor's rules.",
  removed: "Only you can see this. A moderator removed it.",
};

/** Trade ticket: trade data above a perforated divider; the story and feedback below. */
export function PostCard({
  post,
  author,
  now,
  viewer = readOnlyViewer,
  linkToPost = true,
  hideDebrief = false,
}: {
  post: Post;
  author: UserProfile;
  now: number;
  viewer?: PostViewer;
  linkToPost?: boolean;
  /** The post page shows the full debrief in its own panel. */
  hideDebrief?: boolean;
}) {
  const t = post.trade;
  const href = `/posts/${post.id}`;
  return (
    <article aria-label={`Post by @${author.handle}`} className="overflow-hidden rounded-panel border border-gridline bg-glass">
      {post.status !== "published" ? (
        <p role="note" className="border-b border-amber/40 bg-amber/10 px-4 py-2 text-xs text-amber">
          {statusNote[post.status]}
        </p>
      ) : null}
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <Author user={author} createdAt={post.createdAt} now={now} href={linkToPost ? href : null} />
          {viewer.interactive ? <PostMenu targetType="post" targetId={post.id} isOwn={viewer.isOwn} label="More actions for this post" /> : null}
        </div>

        {t ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-[1px] px-1.5 py-0.5 text-xs font-bold", t.direction === "long" ? "bg-ice text-void" : "border border-ice text-ice")}>
                {t.direction === "long" ? "Long" : "Short"}
              </span>
              <Link href={`/stocks/${t.symbol}`} className="readout text-3xl leading-none hover:text-signal">
                {t.symbol}
              </Link>
              <span className="text-sm text-steel">
                {t.instrument === "shares" ? "Shares" : `${t.option!.right === "call" ? "Call" : "Put"} ${formatUsd(t.option!.strike)}, exp ${shortDate(t.option!.expiry)}`}
              </span>
              <span className="ml-auto">
                {post.verified ? (
                  <Chip tone="signal">Broker-verified</Chip>
                ) : (
                  <Chip>Self-reported</Chip>
                )}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <Cell label="Entry">
                {formatUsd(t.entryPrice)}
                <span className="block text-xs text-steel">{shortDate(t.entryDate)}</span>
              </Cell>
              <Cell label={t.open ? "Now (open)" : "Exit"}>
                {t.open ? "Open" : formatUsd(t.exitPrice!)}
                <span className="block text-xs text-steel">{t.open ? "Live P/L" : shortDate(t.exitDate!)}</span>
              </Cell>
              <Cell label="P/L" className="text-right">
                <span className={cn("font-display text-xl font-semibold", t.pnlPct >= 0 ? "text-up" : "text-down")}>
                  {t.pnlPct >= 0 ? "▲" : "▼"}
                  {formatPct(t.pnlPct, 1)}
                </span>
              </Cell>
            </dl>
            <div className="flex flex-wrap gap-1.5">
              {t.sizePct !== null ? <Chip>{t.sizePct}% of portfolio</Chip> : null}
              <Chip tone="magenta">{emotionLabel[t.emotion]}</Chip>
              {t.instrument === "option" ? <Chip>P/L estimated from the underlying</Chip> : null}
              {t.outsideRange ? <Chip tone="amber">Price outside the day&apos;s range</Chip> : null}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Chip tone={post.type === "lesson" ? "signal" : "neutral"}>
              {post.type === "lesson" ? "Lesson" : post.type === "idea" ? "Idea, no position" : "Poll"}
            </Chip>
            {post.ticker ? (
              <Link href={`/stocks/${post.ticker}`} className="readout text-xl hover:text-signal">
                {post.ticker}
              </Link>
            ) : null}
          </div>
        )}
      </div>

      <div className="perforation mx-0" aria-hidden="true" />

      <div className="space-y-3 p-4 pt-2">
        {post.title ? (
          <h3 className="font-display text-lg font-semibold">
            {linkToPost ? (
              <Link href={href} className="hover:text-signal">
                {post.title}
              </Link>
            ) : (
              post.title
            )}
          </h3>
        ) : null}
        {post.thesis ? (
          <p className="text-sm">
            <span className="font-semibold">Why I entered: </span>
            {post.thesis}
          </p>
        ) : null}
        {post.outcome ? (
          <p className="text-sm">
            <span className="font-semibold">What happened: </span>
            {post.outcome}
          </p>
        ) : null}
        {post.body ? <p className="text-sm">{post.body}</p> : null}
        {post.poll ? <Poll postId={post.id} poll={post.poll} myVote={viewer.pollVote} readOnly={!viewer.interactive} /> : null}
        {post.debrief && !hideDebrief ? (
          <div className="rounded-panel border border-signal/40 bg-glass-raised p-3">
            <p className="flex items-center justify-between gap-2 text-xs text-signal">
              <span>{brand.coachName} debrief</span>
              <span className="rounded-full border border-signal/50 px-2">{verdictLabel[post.debrief.verdict]}</span>
            </p>
            <p className="mt-1.5 text-sm font-semibold">{post.debrief.headline}</p>
            <p className="mt-1 text-sm text-steel">
              <span className="text-ice">Lesson: </span>
              {post.debrief.lesson}
            </p>
            <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-steel">
              {brand.aiFooter}
              {linkToPost ? (
                <Link href={href} className="inline-flex min-h-9 items-center text-xs text-signal hover:underline">
                  Read the full debrief
                </Link>
              ) : null}
            </p>
          </div>
        ) : null}
        <PostActions
          postId={post.id}
          reactions={post.reactions}
          mine={viewer.reaction}
          comments={post.commentCount}
          helpful={post.helpfulFeedback}
          href={linkToPost ? `${href}#comments` : null}
          disabled={post.status !== "published"}
        />
        <p className="text-[11px] text-steel">{brand.postFooter}</p>
      </div>
    </article>
  );
}

export const reactionLabels = Object.fromEntries(reactions.map((r) => [r.id, r.label]));
