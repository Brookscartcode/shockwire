"use client";

import { Switch } from "radix-ui";
import { useId } from "react";
import { settingsStore } from "@/lib/client/store";
import type { FxMode } from "@/lib/settings";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils/cn";
import { AccountSection, NotificationSettings } from "./account-settings";
import { AlertsSection, ReferralSection, SubscriptionSection } from "./subscription-settings";

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className="block text-xs text-steel">{hint}</span> : null}
      </label>
      <Switch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
          checked ? "border-signal bg-signal" : "border-steel bg-glass",
        )}
      >
        <Switch.Thumb
          className={cn(
            "block size-5 translate-x-0.5 rounded-full transition-transform",
            checked ? "translate-x-[22px] bg-void" : "bg-steel",
          )}
        />
      </Switch.Root>
    </div>
  );
}

function Group({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="rounded-panel border border-gridline bg-glass px-4 py-3">
      <h2 id={id} className="mb-1 font-display text-lg font-semibold">{title}</h2>
      <div className="hairline">{children}</div>
    </section>
  );
}

export function SettingsClient() {
  const [s, set] = settingsStore.useStore();
  return (
    <div className="space-y-4">
      <Group title="Display" id="display">
        <div className="py-3">
          <p className="mb-2 text-sm font-medium">Screen effects</p>
          <Segmented<FxMode>
            label="Screen effects"
            value={s.fx}
            onChange={(fx) => set({ fx })}
            className="w-full"
            options={[
              { value: "off", label: "Off" },
              { value: "subtle", label: "Subtle" },
              { value: "full", label: "Full" },
            ]}
          />
          <p className="mt-2 text-xs text-steel">
            Subtle adds faint scanlines and a vignette. Full adds a slow scan roll. Effects switch off automatically if
            your device asks for reduced motion or more contrast.
          </p>
        </div>
        <Toggle
          label="Reduce motion"
          hint="Turns off the transmission reveal, the scrolling tape and the radar sweep."
          checked={s.motion === "reduce"}
          onChange={(v) => set({ motion: v ? "reduce" : "system" })}
        />
        <Toggle
          label="Colorblind-safe prices"
          hint="Shows up as blue and down as orange. Arrows and signs stay the same."
          checked={s.colorblind}
          onChange={(colorblind) => set({ colorblind })}
        />
        <Toggle label="Sounds" hint="Retro interface blips. Off by default." checked={s.sound} onChange={(sound) => set({ sound })} />
      </Group>

      <Group title="Account" id="account">
        <AccountSection />
      </Group>

      <Group title="Subscription" id="subscription">
        <SubscriptionSection />
      </Group>

      <Group title="Alerts" id="alerts">
        <AlertsSection />
      </Group>

      <Group title="Invite friends" id="invite">
        <ReferralSection />
      </Group>

      <Group title="Notifications" id="notifications">
        <NotificationSettings Toggle={Toggle} />
      </Group>

      <Group title="About" id="about">
        <p className="py-3 text-sm text-steel">
          Information and education only. Nothing here is investment advice. This preview runs on sample data, marked
          &ldquo;Demo data&rdquo; wherever it appears.
        </p>
      </Group>
    </div>
  );
}
