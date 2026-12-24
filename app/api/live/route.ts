import type { NextRequest } from 'next/server';
import { cursorOf, getSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

// The live feed, as server-sent events. Each event's id is a cursor, which the
// browser sends back when it reconnects so that only missed readings are resent.
export function GET(request: NextRequest) {
  const site = getSite();
  const encoder = new TextEncoder();
  let cursor = request.headers.get('last-event-id') ?? request.nextUrl.searchParams.get('after');
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = () => {
        // Drop a client that has stopped reading rather than queue for it forever.
        if ((controller.desiredSize ?? 0) < -30) {
          stop();
          controller.error(new Error('Client is too slow'));
          return;
        }
        const snapshot = site.snapshot(cursor);
        cursor = cursorOf(snapshot);
        controller.enqueue(encoder.encode(`id: ${cursor}\ndata: ${JSON.stringify(snapshot)}\n\n`));
      };
      stop = site.subscribe(send);
      send();
    },
    cancel: () => stop(),
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
