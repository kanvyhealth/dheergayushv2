import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

/**
 * The one place anything server-side emits a socket event.
 *
 * It exists to break a dependency cycle: the gateway needs `PresenceService` to handle
 * a heartbeat, and `PresenceService` needs to broadcast the result. Injecting the
 * gateway into the service and the service into the gateway is a cycle Nest can only
 * resolve with `forwardRef`, which works right up until something is constructed in an
 * order nobody predicted. A holder the gateway *registers into* has no such problem.
 *
 * It also means every emit in the codebase is greppable from here, which matters for
 * CLAUDE.md rule 3: an event is a notification that state changed, never the thing
 * that changed it.
 */
@Injectable()
export class RealtimeService {
  private server: Server | null = null;

  /** Called once by the gateway when Socket.io finishes initialising. */
  attach(server: Server): void {
    this.server = server;
  }

  /** Room names. One function so a typo cannot silently create an empty room. */
  static userRoom(userId: string): string {
    return `user:${userId}`;
  }

  static doctorRoom(doctorId: string): string {
    return `doctor:${doctorId}`;
  }

  static consultationRoom(consultationId: string): string {
    return `consultation:${consultationId}`;
  }

  /**
   * Emits to a room, or does nothing if sockets are not up yet.
   *
   * Silent rather than throwing: a broadcast is a courtesy. Every server→client event
   * in the contract declares a REST equivalent (`x-socket-events.restEquivalent`), so
   * a client that misses one recovers by polling. Failing the HTTP request that
   * triggered the broadcast would turn a missed notification into a failed booking.
   */
  emit(room: string, event: string, payload: unknown): void {
    this.server?.to(room).emit(event, payload);
  }

  /** Broadcasts to everyone on the namespace. Used for public presence changes. */
  broadcast(event: string, payload: unknown): void {
    this.server?.emit(event, payload);
  }

  get isReady(): boolean {
    return this.server !== null;
  }
}
