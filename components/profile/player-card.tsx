import { maxLevel, rankName, xpForLevel } from "@/config/xp";
import type { UserProfile } from "@/lib/types";
import { PixelAvatar } from "@/components/ui/pixel-avatar";
import { PlanBadge } from "@/components/ui/badges";
import { StatGrid } from "@/components/ui/stat-grid";
import { badgeCatalog } from "@/lib/providers/mock/social";

/** Arcade player card: framed like a cabinet, with level, XP bar, streak and badges. */
export function PlayerCard({ user, label = "Player", showStats = true }: { user: UserProfile; label?: string; showStats?: boolean }) {
  const floor = xpForLevel(user.level);
  const next = xpForLevel(Math.min(maxLevel, user.level + 1));
  const pct = next > floor ? Math.round(((user.xp - floor) / (next - floor)) * 100) : 100;
  return (
    <section aria-label={user.handle ? `${label} card for @${user.handle}` : `${label} card`} className="relative border-2 border-double border-signal/60 bg-glass p-4 [box-shadow:inset_0_0_0_3px_var(--void),inset_0_0_0_4px_var(--gridline)]">
      <p className="readout absolute -top-3 left-4 bg-void px-2 text-lg leading-none text-signal">{label}</p>
      <div className="flex items-center gap-4">
        <PixelAvatar seed={user.avatar} size={72} label={user.handle ? `@${user.handle}'s avatar` : "Your avatar"} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-bold">{user.handle ? `@${user.handle}` : "No handle yet"}</p>
          <p className="text-sm text-steel">{user.displayName}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <PlanBadge plan={user.plan} />
            <span className="text-sm">
              <span className="readout text-xl text-amber">{user.streak}</span> day streak
            </span>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-sm">
          <span>
            Level <span className="readout text-2xl text-signal">{user.level}</span> {rankName(user.level)}
          </span>
          <span className="tabular-nums text-steel">{user.xp.toLocaleString("en-US")} XP</span>
        </div>
        <div className="mt-1 flex h-3 gap-0.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% of the way to level ${user.level + 1}`}>
          {Array.from({ length: 20 }, (_, i) => (
            <span
              key={i}
              className={i < Math.round(pct / 5) ? "bar-fill flex-1 bg-signal" : "flex-1 border border-gridline"}
              style={i < Math.round(pct / 5) ? { animationDelay: `${i * 30}ms` } : undefined}
            />
          ))}
        </div>
      </div>
      {user.bio ? <p className="mt-3 text-sm">{user.bio}</p> : null}
      {user.badges.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Badges">
          {user.badges.map((b) => (
            <li key={b} title={badgeCatalog[b]?.description} className="rounded-[1px] border border-amber/50 px-2 py-0.5 text-xs text-amber">
              {badgeCatalog[b]?.name ?? b}
            </li>
          ))}
        </ul>
      ) : null}
      {showStats ? (
        <StatGrid
          className="mt-4"
          cols={3}
          items={[
            { label: "Trades posted", value: user.stats.tradesPosted },
            { label: "Win rate", value: `${user.stats.winRate}%` },
            { label: "Avg return per trade", value: `${user.stats.avgReturn >= 0 ? "+" : "−"}${Math.abs(user.stats.avgReturn).toFixed(1)}%` },
            { label: "Best trade", value: `+${user.stats.bestTrade.toFixed(1)}%` },
            { label: "Prediction accuracy", value: `${user.stats.predictionAccuracy}%` },
            { label: "Followers", value: user.followers.toLocaleString("en-US") },
          ]}
        />
      ) : null}
    </section>
  );
}
