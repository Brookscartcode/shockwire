import "server-only";
import { EventEmitter } from "node:events";
import pg from "pg";

/**
 * Live Floor updates. Triggers on comments and reactions call pg_notify('floor', ...); one LISTEN
 * connection per server process fans them out to SSE subscribers. On a hosted Supabase project the
 * same triggers work over a direct (session) connection; Supabase Realtime is the alternative there.
 */

export interface FloorEvent {
  kind: "comment" | "reaction";
  post_id: string;
  op?: string;
  id?: string;
  live?: boolean;
}

declare global {
  var __swRealtime: { emitter: EventEmitter; client: pg.Client | null; connecting: Promise<void> | null } | undefined;
}

function state() {
  if (!globalThis.__swRealtime) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0);
    globalThis.__swRealtime = { emitter, client: null, connecting: null };
  }
  return globalThis.__swRealtime;
}

async function connect(): Promise<void> {
  const s = state();
  if (s.client) return;
  if (s.connecting) return s.connecting;
  s.connecting = (async () => {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    client.on("notification", (msg) => {
      if (msg.channel !== "floor" || !msg.payload) return;
      try {
        const event = JSON.parse(msg.payload) as FloorEvent;
        s.emitter.emit(`post:${event.post_id}`, event);
      } catch {
        // Ignore malformed payloads.
      }
    });
    const reset = () => {
      s.client = null;
      client.end().catch(() => {});
      // Reconnect on the next subscription, or shortly if anyone is still listening.
      if (s.emitter.eventNames().length) setTimeout(() => connect().catch(() => {}), 2_000);
    };
    client.on("error", reset);
    client.on("end", () => {
      if (s.client === client) reset();
    });
    await client.connect();
    await client.query("listen floor");
    s.client = client;
  })().finally(() => {
    s.connecting = null;
  });
  return s.connecting;
}

export async function subscribe(postId: string, onEvent: (e: FloorEvent) => void): Promise<() => void> {
  await connect();
  const s = state();
  const channel = `post:${postId}`;
  s.emitter.on(channel, onEvent);
  return () => s.emitter.off(channel, onEvent);
}
