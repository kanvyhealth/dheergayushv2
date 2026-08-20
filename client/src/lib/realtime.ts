'use client';

import * as React from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_NAMESPACE } from '@dheergayush/client-ts';

/**
 * The browser's connection to the `/rt` namespace.
 *
 * One socket per tab, shared by every component that wants it. Socket.io will happily
 * open a second connection if asked, and two connections means two heartbeats, double
 * the presence writes, and a doctor who appears to go offline when one of them drops.
 *
 * The handshake token comes from `/api/socket-token`, which reads the httpOnly session
 * cookie server-side. A signed-out visitor gets `null` and connects anonymously —
 * public presence updates are broadcast namespace-wide and need no identity.
 */

let shared: Socket | null = null;
/**
 * The in-flight `acquire()`, so concurrent callers share one connection.
 *
 * Without this the guarantee in the comment above is false, and quietly. Every
 * `useRealtimeEvent` on a page calls `acquire()` in the same tick; each one awaits
 * `fetchToken()`; every one of them then sees `shared === null` and opens its own
 * socket. The consultation screen mounts seven of these hooks and opened **seven**
 * connections — seven handshakes, seven heartbeats, and a `window.__dgSocket` pointing
 * at whichever finished last while listeners sat on the others.
 *
 * Found by counting "socket connected" lines in the API log during the phase-6 e2e.
 * Nothing in the UI looked wrong.
 */
let pending: Promise<Socket> | null = null;
let refCount = 0;

function socketUrl(): string {
  return `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${SOCKET_NAMESPACE}`;
}

async function fetchToken(): Promise<string | null> {
  try {
    const response = await fetch('/api/socket-token', { cache: 'no-store' });
    if (!response.ok) return null;
    const body = (await response.json()) as { accessToken: string | null };
    return body.accessToken;
  } catch {
    return null;
  }
}

function acquire(): Promise<Socket> {
  if (shared) return Promise.resolve(shared);
  if (pending) return pending;

  pending = open().finally(() => {
    pending = null;
  });

  return pending;
}

async function open(): Promise<Socket> {
  const token = await fetchToken();

  // Re-checked after the await. A `release()` during the token fetch can null this
  // out, and a second caller may have got in first.
  if (shared) return shared;

  shared = io(socketUrl(), {
    // `auth`, not a query parameter: query strings end up in proxy and access logs,
    // which is the last place a bearer token belongs.
    auth: token ? { token } : {},
    transports: ['websocket', 'polling'],
    withCredentials: true,
  });

  /*
    The socket, reachable from the page.

    Two uses, and neither is a hole. Support can ask somebody to check
    `__dgSocket.connected` in a console, which is otherwise unanswerable when a doctor
    reports "it stopped updating"; and `e2e/phase-06.spec.ts` listens for
    `consultation:ring` on it, because the two-second guarantee is about the *event* and
    a DOM assertion would pass on the three-second poll instead.

    It grants nothing new. Anything running on this page can already open its own socket
    with the token from `/api/socket-token`, and every server→client payload delivered
    here is one this session is entitled to — the rooms are joined server-side from
    verified identity, never from a name the client sends.
  */
  (window as unknown as { __dgSocket?: Socket }).__dgSocket = shared;

  return shared;
}

function release(): void {
  refCount -= 1;
  if (refCount > 0 || !shared) return;

  shared.disconnect();
  shared = null;
  delete (window as unknown as { __dgSocket?: Socket }).__dgSocket;
}

/**
 * Subscribes to one server→client event for as long as the component is mounted.
 *
 * Every event in the contract declares a REST equivalent, so a component using this is
 * always an *optimisation* over re-fetching, never the only way it learns something. If
 * the socket never connects, the page still works — it just updates on navigation
 * rather than instantly.
 */
export function useRealtimeEvent<T>(
  event: string,
  onEvent: (payload: T) => void,
  options?: { deferMs?: number },
): { connected: boolean } {
  const [connected, setConnected] = React.useState(false);
  const deferMs = options?.deferMs ?? 0;

  // The handler is read through a ref so that a caller passing an inline arrow does
  // not tear down and re-open the socket on every render.
  const handler = React.useRef(onEvent);
  handler.current = onEvent;

  React.useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;
    let deferTimer: ReturnType<typeof setTimeout> | null = null;

    const listener = (payload: T): void => handler.current(payload);
    const onConnect = (): void => setConnected(true);
    const onDisconnect = (): void => setConnected(false);

    const connect = (): void => {
      refCount += 1;

      void acquire().then((instance) => {
        if (cancelled) {
          release();
          return;
        }

        socket = instance;
        socket.on(event, listener);
        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        if (socket.connected) setConnected(true);
      });
    };

    if (deferMs > 0) {
      deferTimer = setTimeout(connect, deferMs);
    } else {
      connect();
    }

    return () => {
      cancelled = true;
      if (deferTimer) clearTimeout(deferTimer);
      if (!socket) {
        // Cancelled during the defer window before acquire ran.
        return;
      }

      socket.off(event, listener);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      release();
    };
  }, [event, deferMs]);

  return { connected };
}

/**
 * Keeps a heartbeat going while mounted. Doctor portal only.
 *
 * The interval comes from the shared contract constant, not a local number: the server
 * decides a doctor is gone after `PRESENCE_GRACE_MS`, and the two values are one fact.
 */
export function useHeartbeat(event: string, intervalMs: number): void {
  React.useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let socket: Socket | null = null;

    refCount += 1;

    void acquire().then((instance) => {
      if (cancelled) {
        release();
        return;
      }

      socket = instance;
      // Immediately, then on the interval: waiting 15 seconds to send the first one
      // means a doctor who opens the dashboard is offline for those 15 seconds.
      const beat = (): void => {
        socket?.emit(event, { at: new Date().toISOString() });
      };

      beat();
      socket.on('connect', beat);
      timer = setInterval(beat, intervalMs);
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (!socket) return;

      socket.off('connect');
      release();
    };
  }, [event, intervalMs]);
}
