import notifee, { AndroidImportance, EventType, TimestampTrigger, TriggerType } from '@notifee/react-native';
import { Platform } from 'react-native';
import { logger } from '@/utils/logger';

export const NOTIFICATION_CHANNELS = {
  MEETINGS: 'faceonn-meetings',
  REMINDERS: 'faceonn-reminders',
  INVITATIONS: 'faceonn-invitations',
} as const;

export interface NotificationTapTarget {
  type: 'meeting' | 'invitation' | 'notifications';
  roomId?: string;
  meetingId?: string;
}

function extractTargetFromData(data?: Record<string, string | number | object>): NotificationTapTarget | null {
  if (!data) return null;
  const roomId = typeof data.roomId === 'string' ? data.roomId : undefined;
  const meetingId = typeof data.meetingId === 'string' ? data.meetingId : undefined;
  const kind = typeof data.kind === 'string' ? data.kind : undefined;

  if (roomId) {
    return { type: 'meeting', roomId, meetingId };
  }
  if (kind === 'invitation') {
    return { type: 'invitation', meetingId };
  }
  return { type: 'notifications' };
}

export const notificationManager = {
  async ensureChannels(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    await Promise.all([
      notifee.createChannel({
        id: NOTIFICATION_CHANNELS.MEETINGS,
        name: 'Meeting Alerts',
        importance: AndroidImportance.HIGH,
      }),
      notifee.createChannel({
        id: NOTIFICATION_CHANNELS.REMINDERS,
        name: 'Meeting Reminders',
        importance: AndroidImportance.HIGH,
      }),
      notifee.createChannel({
        id: NOTIFICATION_CHANNELS.INVITATIONS,
        name: 'Meeting Invitations',
        importance: AndroidImportance.DEFAULT,
      }),
    ]);
  },

  async displayMeetingInviteNotification(params: {
    title: string;
    hostName: string;
    roomId: string;
    meetingId?: string;
  }): Promise<void> {
    await this.ensureChannels();
    await notifee.displayNotification({
      title: params.title,
      body: `${params.hostName} invited you to join a Faceonn meeting.`,
      data: {
        kind: 'meeting_invite',
        roomId: params.roomId,
        ...(params.meetingId ? { meetingId: params.meetingId } : {}),
      },
      android: {
        channelId: NOTIFICATION_CHANNELS.MEETINGS,
        pressAction: { id: 'default' },
      },
      ios: {
        sound: 'default',
      },
    });
  },

  async scheduleMeetingReminder(params: {
    meetingId: string;
    title: string;
    roomId: string;
    scheduledAtIso: string;
    minutesBefore?: number;
  }): Promise<void> {
    const minutesBefore = params.minutesBefore ?? 10;
    const triggerMs = new Date(params.scheduledAtIso).getTime() - minutesBefore * 60 * 1000;
    if (Number.isNaN(triggerMs) || triggerMs <= Date.now() + 5000) {
      return;
    }

    await this.ensureChannels();
    const trigger: TimestampTrigger = {
      type: TriggerType.TIMESTAMP,
      timestamp: triggerMs,
    };

    try {
      await notifee.createTriggerNotification(
        {
          id: `reminder-${params.meetingId}`,
          title: `Upcoming: ${params.title}`,
          body: `Starts in ${minutesBefore} minutes. Tap to join.`,
          data: {
            kind: 'meeting_reminder',
            roomId: params.roomId,
            meetingId: params.meetingId,
          },
          android: {
            channelId: NOTIFICATION_CHANNELS.REMINDERS,
            pressAction: { id: 'default' },
          },
        },
        trigger,
      );
    } catch (err) {
      logger.warn('Notifications', 'Failed to schedule local reminder', {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async getInitialNotificationTarget(): Promise<NotificationTapTarget | null> {
    const initial = await notifee.getInitialNotification();
    if (!initial?.notification?.data) {
      return null;
    }
    return extractTargetFromData(initial.notification.data);
  },

  subscribeForegroundTaps(onTarget: (target: NotificationTapTarget) => void): () => void {
    return notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS && detail.notification?.data) {
        const target = extractTargetFromData(detail.notification.data);
        if (target) {
          onTarget(target);
        }
      }
    });
  },
};
