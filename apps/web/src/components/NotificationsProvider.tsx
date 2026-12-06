'use client';

import type {
  MarkAllNotificationsReadResult,
  MarkNotificationReadResult,
  NotificationDto,
} from '@ping/shared';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { useToast } from './ToastProvider';
import { getApiBaseUrl, notificationsApi } from '@/lib/api';

export type NotificationSocketEvent =
  | { type: 'new'; notification: NotificationDto; unreadCount: number }
  | { type: 'read'; payload: MarkNotificationReadResult }
  | { type: 'read-all'; payload: MarkAllNotificationsReadResult }
  | { type: 'reconnected' };

type Listener = (event: NotificationSocketEvent) => void;

interface NotificationsContextValue {
  unreadCount: number;
  pulseActive: boolean;
  socketConnected: boolean;
  setUnreadCount: (count: number) => void;
  refreshUnreadCount: () => Promise<void>;
  subscribe: (listener: Listener) => () => void;
}

const PUBLIC_AUTH_PATHS = new Set([
  '/',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
]);

const NotificationsContext = createContext<NotificationsContextValue>({
  unreadCount: 0,
  pulseActive: false,
  socketConnected: false,
  setUnreadCount: () => {},
  refreshUnreadCount: async () => {},
  subscribe: () => () => {},
});

function describeNotificationToast(n: NotificationDto): string {
  switch (n.type) {
    case 'LIKE':
      return `@${n.actor.username} liked your post`;
    case 'REPLY':
      return `@${n.actor.username} replied to your post`;
    case 'REPOST':
      return `@${n.actor.username} reposted your post`;
    case 'FOLLOW':
      return `@${n.actor.username} started following you`;
    case 'REPLY_TO_REPLY':
      return `@${n.actor.username} replied to your reply`;
  }
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { pushToast } = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [pulseActive, setPulseActive] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const listenersRef = useRef<Set<Listener>>(new Set());
  const socketRef = useRef<Socket | null>(null);
  const hadConnectedOnceRef = useRef(false);
  const pulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const emitToListeners = useCallback((event: NotificationSocketEvent) => {
    for (const listener of listenersRef.current) {
      listener(event);
    }
  }, []);

  const triggerPulse = useCallback(() => {
    setPulseActive(true);
    if (pulseTimeoutRef.current) {
      clearTimeout(pulseTimeoutRef.current);
    }
    pulseTimeoutRef.current = setTimeout(() => {
      setPulseActive(false);
    }, 1800);
  }, []);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSocketConnected(false);
    hadConnectedOnceRef.current = false;
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await notificationsApi.unreadCount();
      setUnreadCount(res.unreadCount);
    } catch {
      // Unauthenticated or offline
    }
  }, []);

  const ensureConnected = useCallback(async () => {
    if (PUBLIC_AUTH_PATHS.has(pathname)) {
      disconnectSocket();
      setUnreadCount(0);
      return;
    }

    try {
      const res = await notificationsApi.unreadCount();
      setUnreadCount(res.unreadCount);

      if (socketRef.current) {
        return;
      }

      const socket = io(`${getApiBaseUrl()}/notifications`, {
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1500,
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        setSocketConnected(true);
        if (hadConnectedOnceRef.current) {
          void refreshUnreadCount();
          emitToListeners({ type: 'reconnected' });
        } else {
          hadConnectedOnceRef.current = true;
        }
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
      });

      socket.on(
        'notification:new',
        (payload: { notification: NotificationDto; unreadCount: number }) => {
          setUnreadCount(payload.unreadCount);
          triggerPulse();
          if (pathnameRef.current !== '/notifications') {
            pushToast({
              variant: 'notification',
              title: describeNotificationToast(payload.notification),
              description:
                payload.notification.reply?.content ||
                payload.notification.post?.content ||
                undefined,
            });
          }
          emitToListeners({
            type: 'new',
            notification: payload.notification,
            unreadCount: payload.unreadCount,
          });
        },
      );

      socket.on('notification:read', (payload: MarkNotificationReadResult) => {
        setUnreadCount(payload.unreadCount);
        emitToListeners({ type: 'read', payload });
      });

      socket.on('notification:read-all', (payload: MarkAllNotificationsReadResult) => {
        setUnreadCount(payload.unreadCount);
        emitToListeners({ type: 'read-all', payload });
      });

      socket.on('notification:unread-count', (payload: { unreadCount: number }) => {
        setUnreadCount(payload.unreadCount);
      });
    } catch {
      disconnectSocket();
      setUnreadCount(0);
    }
  }, [pathname, disconnectSocket, emitToListeners, pushToast, refreshUnreadCount, triggerPulse]);

  useEffect(() => {
    void ensureConnected();
  }, [ensureConnected]);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current) clearTimeout(pulseTimeoutRef.current);
      disconnectSocket();
    };
  }, [disconnectSocket]);

  const subscribe = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  return (
    <NotificationsContext.Provider
      value={{
        unreadCount,
        pulseActive,
        socketConnected,
        setUnreadCount,
        refreshUnreadCount,
        subscribe,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationsContext);
}
