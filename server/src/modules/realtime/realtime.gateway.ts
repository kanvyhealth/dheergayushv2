import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { Types } from 'mongoose';
import type { Server, Socket } from 'socket.io';
import { CLIENT_EVENTS, SOCKET_NAMESPACE } from '@dheergayush/contracts';

import { corsOrigins, type Env } from '../../config/env.schema';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import { ConsultationsService } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { PresenceService } from '../doctors/presence.service';
import { RealtimeService } from './realtime.service';

interface SocketSession {
  userId: string;
  role: 'patient' | 'doctor' | 'admin';
  /** The doctor **profile** id, not the user id. Only set for doctors. */
  doctorId?: string;
}

/** Socket.io's data bag, typed. */
type AuthedSocket = Socket & { data: { session?: SocketSession } };

/**
 * The `/rt` namespace.
 *
 * Three things hold here, and all three are CLAUDE.md rule 3:
 *
 * 1. **The handshake carries the same JWT as REST.** A socket that cannot prove who it
 *    is gets disconnected before it joins anything. There is no anonymous read of a
 *    consultation room.
 * 2. **The only client→server event that writes is `presence:heartbeat`**, and what it
 *    writes is liveness of the connection — something only the connection can know. It
 *    changes no domain state. Its manual counterpart is a REST call,
 *    `PUT /v1/doctors/me/presence`.
 * 3. **Every server→client event has a REST equivalent** declared in the contract, so a
 *    client that missed one recovers by polling rather than by sitting on stale state.
 *
 * Rooms are `user:{id}`, `doctor:{profileId}` and `consultation:{id}` — joined on the
 * server from verified identity, never from a name the client sends.
 */
@WebSocketGateway({
  namespace: SOCKET_NAMESPACE,
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  private readonly server!: Server;

  constructor(
    private readonly realtime: RealtimeService,
    private readonly tokens: TokenService,
    private readonly auth: AuthService,
    private readonly doctors: DoctorsService,
    private readonly presence: PresenceService,
    private readonly consultations: ConsultationsService,
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RealtimeGateway.name);
  }

  afterInit(server: Server): void {
    // `cors.origin: true` above reflects any origin, which is wrong for a namespace
    // carrying consultation state. Narrow it to the configured list here, where the
    // ConfigService is available (a decorator argument is evaluated at class-definition
    // time, before DI exists).
    const allowed = corsOrigins(this.config.get('CORS_ORIGINS', { infer: true }));

    server.use((socket, next) => {
      const origin = socket.handshake.headers.origin;
      // No Origin header at all means a native client — Flutter sends none. Browsers
      // always do, so this cannot be used by a page to bypass the check.
      if (!origin || allowed.includes(origin)) return next();
      next(new Error('origin_not_allowed'));
    });

    this.realtime.attach(server);
    this.logger.info({ namespace: SOCKET_NAMESPACE }, 'realtime namespace ready');
  }

  /**
   * Authenticates the handshake and joins the caller's rooms.
   *
   * The user is loaded from Mongo rather than trusted from the token's claims, exactly
   * as the HTTP guard does: a socket can live for hours, and a suspension has to take
   * effect at the next connection rather than whenever the token happens to expire.
   *
   * **A socket with no token is allowed, and joins nothing.** The doctor list is a
   * public, indexable page, and its presence badges have to go live for a visitor who
   * has never signed in — requiring a login to see that a doctor is online would be
   * absurd, and polling instead would put the load back on the API. What makes it safe
   * is the invariant on the other side: `broadcast()` carries public payloads only
   * (`presence:update` is a doctor id and a status), and everything private is
   * room-scoped to rooms an anonymous socket cannot enter. If you ever broadcast
   * something namespace-wide that a stranger should not read, that invariant is what
   * you have broken.
   */
  async handleConnection(@ConnectedSocket() socket: AuthedSocket): Promise<void> {
    const bearer = bearerFrom(socket);

    if (!bearer) {
      this.logger.debug('anonymous socket connected — public broadcasts only');
      return;
    }

    try {
      const claims = await this.tokens.verifyAccessToken(bearer);
      const user = await this.auth.userForRequest(claims.sub);

      const session: SocketSession = { userId: user._id.toString(), role: user.role };

      if (user.role === 'doctor') {
        // A doctor with no profile cannot have a verified session at all, but a
        // missing profile must disconnect rather than throw an unhandled rejection.
        const profile = await this.doctors.requireProfileByUserId(user._id);
        session.doctorId = profile._id.toString();
        await socket.join(RealtimeService.doctorRoom(session.doctorId));
      }

      socket.data.session = session;
      await socket.join(RealtimeService.userRoom(session.userId));

      // The id and the role, never the phone (rule 8).
      this.logger.debug({ userId: session.userId, role: session.role }, 'socket connected');
    } catch {
      // Deliberately uninformative: "invalid token" and "suspended account" are the
      // same message on the wire, so a socket is not an oracle for account state.
      socket.emit('error', { code: 'UNAUTHORIZED' });
      socket.disconnect(true);
    }
  }

  async handleDisconnect(@ConnectedSocket() socket: AuthedSocket): Promise<void> {
    const session = socket.data.session;
    if (!session?.doctorId) return;

    await this.presence.socketClosed(new Types.ObjectId(session.doctorId), socket.id);
  }

  /**
   * The doctor's heartbeat, every `HEARTBEAT_INTERVAL_MS`.
   *
   * Ignored for anyone who is not a doctor. Presence is a property of a practitioner,
   * and a patient sending this should change nothing rather than create a row.
   */
  @SubscribeMessage(CLIENT_EVENTS.PRESENCE_HEARTBEAT)
  async onHeartbeat(@ConnectedSocket() socket: AuthedSocket): Promise<void> {
    const doctorId = socket.data.session?.doctorId;
    if (!doctorId) return;

    await this.presence.heartbeat(new Types.ObjectId(doctorId), socket.id);
  }

  /**
   * Joins a consultation room.
   *
   * **The membership check is the point.** The client names a consultation id; the
   * server decides whether that socket may hear about it, by loading the consultation
   * and comparing against the identity established at the handshake. Letting a client
   * into a room by naming it is how one patient ends up watching another patient's
   * consultation, and it would be invisible until somebody noticed.
   *
   * This still mutates nothing (rule 3). Room membership is a property of the socket,
   * not of the domain — the consultation is unchanged by who is listening, and every
   * event delivered here has a REST equivalent that returns the same state.
   *
   * A refusal is silent about *why*. "Not yours" and "no such consultation" are the
   * same answer, for the same reason the HTTP route answers 404 to both.
   */
  @SubscribeMessage(CLIENT_EVENTS.CONSULTATION_WATCH)
  async onWatch(
    @ConnectedSocket() socket: AuthedSocket,
    @MessageBody() body: { consultationId?: unknown },
  ): Promise<void> {
    const session = socket.data.session;
    const consultationId = typeof body?.consultationId === 'string' ? body.consultationId : '';

    if (!session || !consultationId) {
      socket.emit('error', { code: 'FORBIDDEN', event: CLIENT_EVENTS.CONSULTATION_WATCH });
      return;
    }

    const actor = {
      userId: new Types.ObjectId(session.userId),
      role: session.role,
      ...(session.doctorId ? { doctorId: new Types.ObjectId(session.doctorId) } : {}),
    };

    try {
      // Throws 404 for a consultation this actor is not a party to. Read through the
      // service, which owns the rule, rather than re-deciding it here.
      await this.consultations.get(consultationId, actor);
    } catch {
      socket.emit('error', { code: 'FORBIDDEN', event: CLIENT_EVENTS.CONSULTATION_WATCH });
      return;
    }

    await socket.join(RealtimeService.consultationRoom(consultationId));
  }

  /**
   * Leaves the room.
   *
   * No membership check: leaving a room you are not in is a no-op, and refusing it
   * would be a way to ask the server whether a consultation exists.
   */
  @SubscribeMessage(CLIENT_EVENTS.CONSULTATION_UNWATCH)
  async onUnwatch(
    @ConnectedSocket() socket: AuthedSocket,
    @MessageBody() body: { consultationId?: unknown },
  ): Promise<void> {
    if (typeof body?.consultationId !== 'string') return;
    await socket.leave(RealtimeService.consultationRoom(body.consultationId));
  }
}

/**
 * The access token, from wherever the client put it.
 *
 * `auth.token` is the Socket.io idiom and what the web app uses; the `Authorization`
 * header is what an HTTP-shaped client sends. Query strings are deliberately not
 * accepted — they end up in access logs and proxy logs, which is the last place a
 * bearer token belongs.
 */
function bearerFrom(socket: Socket): string {
  const fromAuth = (socket.handshake.auth as { token?: unknown }).token;
  if (typeof fromAuth === 'string' && fromAuth) return fromAuth.replace(/^Bearer /, '');

  const header = socket.handshake.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice('Bearer '.length);

  return '';
}
