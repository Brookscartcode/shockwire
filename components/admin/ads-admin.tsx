"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adPlacements } from "@/config/ads";
import { categories } from "@/config/feed";
import type { CampaignStats, PartnerStats } from "@/lib/admin/money";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/badges";
import { Field, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "That didn't save.");
  return data;
}

const pct = (clicks: number, imps: number) => (imps === 0 ? "—" : `${((clicks / imps) * 100).toFixed(1)}%`);
const csv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

type Draft = Omit<CampaignStats, "impressions" | "clicks" | "impressionsToday" | "isSample" | "id"> & { id?: string };
const blank: Draft = {
  name: "",
  advertiser: "",
  headline: "",
  body: "",
  cta: "Learn more",
  url: "https://",
  placements: ["feed"],
  tabs: [],
  categories: [],
  countries: [],
  dailyCapPerViewer: 3,
  weight: 1,
  active: true,
};

function CampaignForm({ initial, onDone }: { initial: Draft; onDone: () => void }) {
  const toast = useToast();
  const [d, setD] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD({ ...d, [k]: v });
  const text = (k: "name" | "advertiser" | "headline" | "body" | "cta" | "url", label: string) => (
    <Field id={`c-${k}`} label={label}>
      <input id={`c-${k}`} className={inputClass} value={d[k]} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await post("/api/admin/ads", { action: "save", campaign: d });
      toast("Campaign saved.");
      onDone();
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-panel border border-gridline bg-glass p-4 sm:grid-cols-2">
      {text("name", "Campaign name")}
      {text("advertiser", "Advertiser")}
      {text("headline", "Headline")}
      {text("cta", "Button text")}
      <div className="sm:col-span-2">{text("body", "Body")}</div>
      <div className="sm:col-span-2">{text("url", "Destination (https only)")}</div>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-semibold">Placements</legend>
        <div className="mt-1 flex flex-wrap gap-3">
          {adPlacements.map((p) => (
            <label key={p} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={d.placements.includes(p)}
                onChange={(e) => set("placements", e.target.checked ? [...d.placements, p] : d.placements.filter((x) => x !== p))}
                className="size-5 accent-[var(--signal)]"
              />
              {p}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="c-cats" label="Categories" hint={`Comma separated; empty runs anywhere. ${categories.map((c) => c.id).join(", ")}`}>
        <input id="c-cats" className={inputClass} value={d.categories.join(", ")} onChange={(e) => set("categories", csv(e.target.value))} />
      </Field>
      <Field id="c-countries" label="Countries" hint="ISO codes, comma separated; empty means everywhere">
        <input id="c-countries" className={inputClass} value={d.countries.join(", ")} onChange={(e) => set("countries", csv(e.target.value.toUpperCase()))} />
      </Field>
      <Field id="c-cap" label="Daily cap per viewer">
        <input id="c-cap" type="number" min={1} max={20} className={inputClass} value={d.dailyCapPerViewer} onChange={(e) => set("dailyCapPerViewer", Number(e.target.value))} />
      </Field>
      <Field id="c-weight" label="Weight (1–10)">
        <input id="c-weight" type="number" min={1} max={10} className={inputClass} value={d.weight} onChange={(e) => set("weight", Number(e.target.value))} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save campaign"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function AdsAdmin({ campaigns }: { campaigns: CampaignStats[] }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const done = () => {
    setEditing(null);
    router.refresh();
  };
  const toggle = async (c: CampaignStats) => {
    try {
      await post("/api/admin/ads", { action: "toggle", id: c.id, active: !c.active });
      toast(c.active ? "Paused." : "Running.");
      router.refresh();
    } catch (err) {
      toast((err as Error).message);
    }
  };
  return (
    <div className="space-y-4">
      {editing ? <CampaignForm key={editing.id ?? "new"} initial={editing} onDone={done} /> : <Button onClick={() => setEditing(blank)}>New campaign</Button>}
      <div tabIndex={0} role="region" aria-label="Campaigns" className="overflow-x-auto rounded-panel border border-gridline bg-glass">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Ad campaigns with impressions, clicks and click-through rate</caption>
          <thead className="text-xs text-steel">
            <tr>
              <th scope="col" className="px-3 py-2 font-normal">Campaign</th>
              <th scope="col" className="px-3 py-2 font-normal">Placements</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">Today</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">Impressions</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">Clicks</th>
              <th scope="col" className="px-3 py-2 text-right font-normal">CTR</th>
              <th scope="col" className="px-3 py-2 font-normal"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id} className="border-t border-gridline/60 align-top">
                <td className="px-3 py-2">
                  <span className="block font-semibold">{c.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-steel">
                    {c.advertiser} · {c.active ? "running" : "paused"} {c.isSample ? <DemoBadge /> : null}
                  </span>
                </td>
                <td className="px-3 py-2 text-steel">{c.placements.join(", ")}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.impressionsToday}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.impressions}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.clicks}</td>
                <td className="px-3 py-2 text-right tabular-nums">{pct(c.clicks, c.impressions)}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>Edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => toggle(c)}>{c.active ? "Pause" : "Run"}</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AffiliatesAdmin({ partners }: { partners: PartnerStats[] }) {
  const router = useRouter();
  const toast = useToast();
  const toggle = async (p: PartnerStats) => {
    try {
      await post("/api/admin/affiliates", { id: p.id, enabled: !p.enabled });
      toast(p.enabled ? "Switched off." : "Switched on.");
      router.refresh();
    } catch (err) {
      toast((err as Error).message);
    }
  };
  return (
    <div tabIndex={0} role="region" aria-label="Partners" className="overflow-x-auto rounded-panel border border-gridline bg-glass">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Affiliate partners with click counts</caption>
        <thead className="text-xs text-steel">
          <tr>
            <th scope="col" className="px-3 py-2 font-normal">Partner</th>
            <th scope="col" className="px-3 py-2 font-normal">Placements</th>
            <th scope="col" className="px-3 py-2 text-right font-normal">Clicks (30 days)</th>
            <th scope="col" className="px-3 py-2 text-right font-normal">All time</th>
            <th scope="col" className="px-3 py-2 font-normal"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {partners.map((p) => (
            <tr key={p.id} className="border-t border-gridline/60">
              <td className="px-3 py-2">
                <span className="block font-semibold">{p.name}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-steel">
                  {p.kind} · {p.enabled ? "on" : "off"} {p.isSample ? <DemoBadge /> : null}
                </span>
              </td>
              <td className="px-3 py-2 text-steel">{p.placements.join(", ")}</td>
              <td className="px-3 py-2 text-right tabular-nums">{p.clicks30d}</td>
              <td className="px-3 py-2 text-right tabular-nums">{p.clicks}</td>
              <td className="px-3 py-2">
                <Button size="sm" variant="secondary" onClick={() => toggle(p)}>{p.enabled ? "Switch off" : "Switch on"}</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
