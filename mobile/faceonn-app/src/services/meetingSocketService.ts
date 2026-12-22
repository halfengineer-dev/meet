import { io, Socket } from 'socket.io-client';
import { getEnvConfig } from '@/config/env';
import { logger } from '@/utils/logger';

export interface MeetingLifecycleHandlers {
  onHostJoined?: () => void;
  onStarted?: () => void;
  onEnded?: (payload?: { reason?: string }) => void;
  onCancelled?: () => void;
}

class MeetingSocketService {
  private socket: Socket | null = null;
  private activeRoom: string | null = null;

  connectAndSubscribe(roomId: string, accessToken: string | null, handlers: MeetingLifecycleHandlers): () => void {
    this.disconnect();
    if (!accessToken) {
      return () => {};
    }

    const env = getEnvConfig();
    const normalized = roomId.toLowerCase().trim();
    this.activeRoom = normalized;

    const socket = io(env.socketUrl, {
      transports: ['websocket'],
      auth: { token: `Bearer ${accessToken}` },
      reconnection: true,
      reconnectionAttempts: 5,
      timeout: 10000,
    });

    this.socket = socket;

    socket.on('connect', () => {
      socket.emit('meeting:subscribe', normalized);
    });

    socket.on('meeting:host-joined', () => handlers.onHostJoined?.());
    socket.on('meeting:started', () => handlers.onStarted?.());
    socket.on('meeting:ended', payload => handlers.onEnded?.(payload));
    socket.on('meeting:cancelled', () => handlers.onCancelled?.());
    socket.on('connect_error', err => {
      logger.warn('MeetingSocket', 'Socket connection error', { message: err.message });
    });

    return () => {
      this.disconnect();
    };
  }

  disconnect(): void {
    if (this.socket) {
      if (this.activeRoom) {
        this.socket.emit('meeting:unsubscribe', this.activeRoom);
      }
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.activeRoom = null;
    }
  }
}

export const meetingSocketService = new MeetingSocketService();
