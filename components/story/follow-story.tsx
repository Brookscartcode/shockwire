"use client";

import { useUserState } from "@/lib/client/account";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function FollowStory({ storyId }: { storyId: string }) {
  const [state, set, { requireAccount }] = useUserState();
  const toast = useToast();
  const following = state.followedStories.includes(storyId);
  return (
    <Button
      variant={following ? "secondary" : "primary"}
      aria-pressed={following}
      onClick={() => {
        set({ followedStories: following ? state.followedStories.filter((s) => s !== storyId) : [...state.followedStories, storyId] });
        const done = () => toast("Following story. New events will rank higher in your feed.");
        if (following) toast("Stopped following story");
        else if (requireAccount("follow", "Following on this device. Create a free account to get story updates.", done)) done();
      }}
    >
      {following ? "Following" : "Follow story"}
    </Button>
  );
}
