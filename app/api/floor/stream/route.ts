import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { hasDatabase } from "@/lib/db";
import { subscribe } from "@/lib/realtime";

const query = z.object({ post: z.string().min(1).max(80) });
const heartbeatMs = 25_000;

/**
 * Server-sent events for one post: a ping whenever its comments or reactions change. The payload carries
 * ids only; clients refetch through /api/floor/comments, which applies RLS for the viewer.
 */
export async function GET(req: NextRequest) {
  await connection();
  const parsed = query.safeParse({ post: req.nextUrl.searchParams.get("post") });
  if (!parsed.success) return new Response("Give a post id.", { status: 400 });
  if (!hasDatabase()) return new Response("Live updates need a database.", { status: 503 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = await subscribe(parsed.data.post, (e) => send(e.kind, { kind: e.kind, id: e.id ?? null }));
      const beat = setInterval(() => send("ping", {}), heartbeatMs);
      cleanup = () => {
        clearInterval(beat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };
      req.signal.addEventListener("abort", () => cleanup());
      send("ready", {});
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
