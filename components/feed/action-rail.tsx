"use client";

import { useState } from "react";
import type { MarketEvent } from "@/lib/types";
import { useAccount, useUserState } from "@/lib/client/account";
import { cn } from "@/lib/utils/cn";
import { formatCompact } from "@/lib/utils/format";
import { PixelIcon, type PixelIconName } from "@/components/icons/pixel";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { PixelAvatar } from "@/components/ui/pixel-avatar";

function RailButton({
  icon,
  label,
  count,
  active,
  onClick,
  tone = "signal",
}: {
  icon: PixelIconName;
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
  tone?: "signal" | "magenta";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={cn(
        "flex size-12 flex-col items-center justify-center gap-0.5 rounded-panel border border-gridline bg-glass/90 text-[10px] backdrop-blur-sm hover:bg-glass-raised",
        active ? (tone === "magenta" ? "text-magenta" : "text-signal") : "text-steel hover:text-ice",
      )}
    >
      <PixelIcon name={icon} size={20} />
      {count !== undefined ? <span className="tabular-nums leading-none">{formatCompact(count)}</span> : null}
    </button>
  );
}

const SAMPLE_COMMENTS = [
  { handle: "tapequeen", avatar: 3, text: "Watching whether tanker rates hold after the first day. They usually overshoot." },
  { handle: "stopsfirst", avatar: 12, text: "Reminder: the first move on these is often the wrong one. Size small if you trade it." },
  { handle: "macro_mo", avatar: 11, text: "Curious whether the measured impact ends up lower than predicted here." },
];

/** React, comment, save, share and follow story. Guest actions stay on this device until sign-in. */
export function ActionRail({ event }: { event: MarketEvent }) {
  const [guest, setGuest, { requireAccount, signedIn }] = useUserState();
  const { openAuth } = useAccount();
  const toast = useToast();
  const [comments, setComments] = useState(false);
  const reacted = guest.reactions[event.id] === "fire";
  const saved = guest.savedEvents.includes(event.id);
  const following = event.storyId ? guest.followedStories.includes(event.storyId) : false;

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const share = async () => {
    const url = `${window.location.origin}/events/${event.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      /* user cancelled the share sheet */
    }
  };

  return (
    <div className="absolute bottom-4 right-3 flex flex-col gap-2 sm:right-5">
      <RailButton
        icon="react"
        label={reacted ? "Remove reaction" : "React"}
        count={event.engagement.reactions + (reacted ? 1 : 0)}
        active={reacted}
        tone="magenta"
        onClick={() => {
          const next = { ...guest.reactions };
          if (reacted) delete next[event.id];
          else next[event.id] = "fire";
          setGuest({ reactions: next });
        }}
      />
      <RailButton icon="comment" label="Comments" count={event.engagement.comments} tone="magenta" onClick={() => setComments(true)} />
      <RailButton
        icon={saved ? "saved" : "save"}
        label={saved ? "Remove from saved" : "Save event"}
        active={saved}
        onClick={() => {
          setGuest({ savedEvents: toggle(guest.savedEvents, event.id) });
          if (saved) toast("Removed from saved");
          else if (requireAccount("save", "Saved on this device. Create a free account to keep your saves everywhere.", () => toast("Saved on this device"))) {
            toast("Event saved");
          }
        }}
      />
      <RailButton icon="share" label="Share" onClick={share} />
      {event.storyId ? (
        <RailButton
          icon="follow"
          label={following ? "Unfollow story" : "Follow story"}
          active={following}
          onClick={() => {
            setGuest({ followedStories: toggle(guest.followedStories, event.storyId!) });
            if (following) toast("Stopped following story");
            else if (requireAccount("follow", "Following on this device. Create a free account to get story updates.", () => toast("Following story"))) {
              toast("Following story");
            }
          }}
        />
      ) : null}

      <Sheet open={comments} onOpenChange={setComments} title="Comments" description={event.title}>
        <ul className="hairline">
          {SAMPLE_COMMENTS.map((c) => (
            <li key={c.handle} className="flex gap-3 py-3">
              <PixelAvatar seed={c.avatar} size={32} />
              <div>
                <p className="text-sm text-magenta">@{c.handle}</p>
                <p className="text-sm">{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="sticky bottom-0 -mx-5 mt-2 border-t border-gridline bg-glass-raised px-5 py-3">
          {signedIn ? (
            <p className="text-sm text-steel">Comments open with the Floor in the next update. These are sample comments.</p>
          ) : (
            <>
              <p className="mb-2 text-sm text-steel">Sign up to join the conversation. It takes about a minute.</p>
              <Button
                variant="people"
                className="w-full"
                onClick={() => {
                  setComments(false);
                  openAuth("Create a free account to comment and react.");
                }}
              >
                Sign up to comment
              </Button>
            </>
          )}
        </div>
      </Sheet>
    </div>
  );
}
