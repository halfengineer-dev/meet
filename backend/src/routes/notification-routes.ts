import { Router } from 'express';
import { requireAuth, AuthenticatedRequest } from '../auth/middleware';
import { adminStore } from '../db/repositories/admin-store';
import { invitationRepository } from '../db/repositories/invitation-repository';
import { meetingRepository } from '../db/repositories/meeting-repository';
import { mobileRepository } from '../db/repositories/mobile-repository';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

// GET /api/notifications - Real user notifications (invitations, upcoming reminders, published announcements)
notificationRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const [readIds, invitations, meetings, announcements] = await Promise.all([
      mobileRepository.getReadNotificationIds(user.id),
      invitationRepository.listByEmail(user.email),
      meetingRepository.listUserMeetings(user.id),
      adminStore.listAnnouncements(),
    ]);

    const now = Date.now();
    const horizonMs = 24 * 60 * 60 * 1000;
    const notifications: Array<{
      id: string;
      title: string;
      message: string;
      type: 'info' | 'meeting_reminder' | 'invitation' | 'announcement' | 'security';
      isRead: boolean;
      meetingId?: string | null;
      roomId?: string | null;
      createdAt: string;
    }> = [];

    // 1. Meeting invitations for this user
    for (const inv of invitations) {
      if (inv.status === 'cancelled') continue;
      const meeting = await meetingRepository.findById(inv.meeting_id);
      if (!meeting || meeting.series_status === 'cancelled') continue;
      const id = `inv:${inv.id}`;
      notifications.push({
        id,
        title: `Meeting invitation: ${meeting.title}`,
        message:
          inv.status === 'pending'
            ? `You are invited to join room ${meeting.room_id}.`
            : `Invitation ${inv.status}.`,
        type: 'invitation',
        isRead: readIds.has(id),
        meetingId: meeting.id,
        roomId: meeting.room_id,
        createdAt: (inv.invited_at instanceof Date ? inv.invited_at : new Date(inv.invited_at)).toISOString(),
      });
    }

    // 2. Upcoming meetings in next 24h
    for (const m of meetings) {
      if (m.series_status === 'cancelled' || m.status === 'cancelled' || !m.scheduled_at) continue;
      const scheduledMs = new Date(m.scheduled_at).getTime();
      if (scheduledMs >= now - 15 * 60 * 1000 && scheduledMs <= now + horizonMs) {
        const id = `reminder:${m.id}:${Math.floor(scheduledMs / 60000)}`;
        const mins = Math.max(0, Math.round((scheduledMs - now) / 60000));
        notifications.push({
          id,
          title: `Upcoming: ${m.title}`,
          message: mins <= 1 ? 'Starting now' : `Starts in ${mins} minutes`,
          type: 'meeting_reminder',
          isRead: readIds.has(id),
          meetingId: m.id,
          roomId: m.room_id,
          createdAt: (m.updated_at instanceof Date ? m.updated_at : new Date(m.updated_at)).toISOString(),
        });
      }
    }

    // 3. Published platform/org announcements
    for (const ann of announcements) {
      if (ann.status !== 'published') continue;
      if (ann.expires_at && new Date(ann.expires_at).getTime() < now) continue;
      if (
        ann.target_scope === 'organizations' &&
        (!user.organization_id || !ann.target_ids?.includes(user.organization_id))
      ) {
        continue;
      }

      const publishedAt = ann.published_at || ann.created_at;
      const createdAtIso = publishedAt instanceof Date
        ? publishedAt.toISOString()
        : new Date(publishedAt).toISOString();
      const id = `ann:${ann.id}`;
      notifications.push({
        id,
        title: ann.title,
        message: ann.body,
        type: 'announcement',
        isRead: readIds.has(id),
        meetingId: null,
        roomId: null,
        createdAt: createdAtIso,
      });
    }

    notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    res.json({ notifications, unreadCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load notifications' });
  }
});

// POST /api/notifications/:id/read
notificationRouter.post('/:id/read', async (req: AuthenticatedRequest, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await mobileRepository.markNotificationRead(req.user!.id, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to mark notification as read' });
  }
});

// POST /api/notifications/read-all
notificationRouter.post('/read-all', async (req: AuthenticatedRequest, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x: unknown) => typeof x === 'string') : [];
    if (ids.length > 0) {
      await mobileRepository.markManyRead(req.user!.id, ids);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to mark notifications read' });
  }
});

// POST /api/notifications/devices
notificationRouter.post('/devices', async (req: AuthenticatedRequest, res) => {
  try {
    const { token, platform, deviceName, appVersion } = req.body || {};
    if (!token || typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Device push token is required' });
      return;
    }
    if (platform !== 'ios' && platform !== 'android') {
      res.status(400).json({ error: 'Platform must be ios or android' });
      return;
    }
    const device = await mobileRepository.registerPushDevice({
      userId: req.user!.id,
      token,
      platform,
      deviceName,
      appVersion,
    });
    res.status(201).json({
      device: {
        id: device.id,
        platform: device.platform,
        deviceName: device.device_name,
        updatedAt: device.updated_at,
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to register push device' });
  }
});

// DELETE /api/notifications/devices/:token
notificationRouter.delete('/devices/:token', async (req: AuthenticatedRequest, res) => {
  try {
    const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
    const removed = await mobileRepository.unregisterPushDevice(req.user!.id, token);
    res.json({ success: removed });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to unregister push device' });
  }
});
