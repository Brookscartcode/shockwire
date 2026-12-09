"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "unsupported" | "off" | "on" | "blocked" | "unavailable" | "loading";

/** Turn Web Push on or off for this browser. On iPhone it needs the app on the Home Screen. */
export function PushToggle() {
  const toast = useToast();
  const [state, setState] = useState<State>("loading");
  const [key, setKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return alive && setState("unsupported");
      const r = await fetch("/api/push").then((x) => x.json()).catch(() => ({ enabled: false }));
      if (!r.enabled) return alive && setState("unavailable");
      setKey(r.publicKey);
      if (Notification.permission === "denied") return alive && setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (alive) setState(sub ? "on" : "off");
    })();
    return () => {
      alive = false;
    };
  }, []);

  const turnOn = async () => {
    if (!key) return;
    setState("loading");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "blocked" : "off");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
      const res = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't turn on push.");
      setState("on");
      toast("Push alerts are on for this device.");
    } catch (e) {
      setState("off");
      toast((e as Error).message, "error");
    }
  };

  const turnOff = async () => {
    setState("loading");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
  };

  if (state === "unsupported") return <p className="text-xs text-steel">This browser doesn&apos;t support push. On iPhone, add SHOCKWIRE to your Home Screen first.</p>;
  if (state === "unavailable") return <p className="text-xs text-steel">Push alerts aren&apos;t set up on this server yet. You&apos;ll still see everything in Notifications.</p>;
  if (state === "blocked") return <p className="text-xs text-steel">Notifications are blocked for this site in your browser settings.</p>;
  return state === "on" ? (
    <Button variant="secondary" size="sm" onClick={turnOff}>
      Turn off push on this device
    </Button>
  ) : (
    <Button variant="secondary" size="sm" onClick={turnOn} disabled={state === "loading"}>
      Turn on push on this device
    </Button>
  );
}
