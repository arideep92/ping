import { Inject, Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  AUTH_CONSTANTS,
  type MarkAllNotificationsReadResult,
  type MarkNotificationReadResult,
  type NotificationDto,
} from '@ping/shared';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';
import { isOriginAllowed, loadAppConfig } from '../config/env';

const GATEWAY_APP_CONFIG = loadAppConfig();

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function extractSocketToken(client: Socket): string | undefined {
  const authToken = client.handshake.auth?.['token'];
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.trim();
  }

  const authHeader = client.handshake.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token.length > 0) return token;
  }

  const cookies = parseCookieHeader(client.handshake.headers['cookie']);
  const cookieToken = cookies[AUTH_CONSTANTS.SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.length > 0) {
    return cookieToken;
  }

  return undefined;
}

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = isOriginAllowed(origin, GATEWAY_APP_CONFIG);
      callback(allowed ? null : new Error('Origin not allowed'), allowed);
    },
    credentials: true,
  },
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(NotificationsGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  getUserRoom(userId: string): string {
    return `user:${userId}`;
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = extractSocketToken(client);
      if (!token) {
        client.disconnect(true);
        return;
      }

      const auth = await this.authService.validateSession(token);
      if (!auth) {
        client.disconnect(true);
        return;
      }

      client.data['userId'] = auth.user.id;
      await client.join(this.getUserRoom(auth.user.id));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Socket auth error';
      this.logger.warn(`Rejected notification socket connection: ${msg}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket): void {
    // Room membership is automatically cleaned up by Socket.IO
  }

  emitNewNotification(
    recipientId: string,
    notification: NotificationDto,
    unreadCount: number,
  ): void {
    if (!this.server) return;
    const room = this.getUserRoom(recipientId);
    this.server.to(room).emit('notification:new', { notification, unreadCount });
    this.server.to(room).emit('notification:unread-count', { unreadCount });
  }

  emitNotificationRead(recipientId: string, payload: MarkNotificationReadResult): void {
    if (!this.server) return;
    const room = this.getUserRoom(recipientId);
    this.server.to(room).emit('notification:read', payload);
    this.server.to(room).emit('notification:unread-count', { unreadCount: payload.unreadCount });
  }

  emitAllRead(recipientId: string, payload: MarkAllNotificationsReadResult): void {
    if (!this.server) return;
    const room = this.getUserRoom(recipientId);
    this.server.to(room).emit('notification:read-all', payload);
    this.server.to(room).emit('notification:unread-count', { unreadCount: payload.unreadCount });
  }

  emitUnreadCount(recipientId: string, unreadCount: number): void {
    if (!this.server) return;
    this.server
      .to(this.getUserRoom(recipientId))
      .emit('notification:unread-count', { unreadCount });
  }
}
