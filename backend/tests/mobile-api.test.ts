import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createHttpServer } from '../src/server/http';
import { authService } from '../src/auth/auth-service';
import { userRepository } from '../src/db/repositories/user-repository';
import { sessionRepository } from '../src/db/repositories/session-repository';
import { meetingRepository } from '../src/db/repositories/meeting-repository';
import { invitationRepository } from '../src/db/repositories/invitation-repository';
import { adminStore } from '../src/db/repositories/admin-store';

const app = createHttpServer();

describe('Faceonn Mobile API Contract', () => {
  let adminToken = '';
  let userToken = '';
  let userRefreshToken = '';
  let inviteeToken = '';

  beforeAll(async () => {
    await userRepository.clearAll();
    await sessionRepository.clearAll();
    await meetingRepository.clearAll();
    await invitationRepository.clearAll();

    const admin = await authService.register('Mobile Admin', 'mobileadmin@faceonn.test', 'AdminPass123!');
    await userRepository.updateUser(admin.user.id, { role: 'admin' });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ email: 'mobileadmin@faceonn.test', password: 'AdminPass123!' });
    adminToken = adminLogin.body.accessToken;

    await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Mobile Host',
        email: 'mobilehost@faceonn.test',
        password: 'HostPass123!',
        role: 'user',
      });

    await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Mobile Invitee',
        email: 'mobileinvitee@faceonn.test',
        password: 'InviteePass123!',
        role: 'user',
      });

    const hostLogin = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ email: 'mobilehost@faceonn.test', password: 'HostPass123!' });
    userToken = hostLogin.body.accessToken;
    userRefreshToken = hostLogin.body.refreshToken;

    const inviteeLogin = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ email: 'mobileinvitee@faceonn.test', password: 'InviteePass123!' });
    inviteeToken = inviteeLogin.body.accessToken;
  });

  afterAll(async () => {
    await userRepository.clearAll();
    await sessionRepository.clearAll();
    await meetingRepository.clearAll();
    await invitationRepository.clearAll();
  });

  it('delivers refreshToken in JSON only for X-Client-Type: mobile and rotates it cleanly', async () => {
    // Browser login omits refreshToken from JSON body
    const webRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'mobilehost@faceonn.test', password: 'HostPass123!' });
    expect(webRes.status).toBe(200);
    expect(webRes.body.refreshToken).toBeUndefined();

    // Mobile refresh returns rotated refreshToken
    expect(userRefreshToken).toBeTruthy();
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('X-Client-Type', 'mobile')
      .send({ refreshToken: userRefreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).not.toBe(userRefreshToken);
    userToken = refreshRes.body.accessToken;
    userRefreshToken = refreshRes.body.refreshToken;
  });

  it('allows self-service profile update and password change', async () => {
    const patchRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Updated Mobile Host' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.name).toBe('Updated Mobile Host');

    const badPw = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ currentPassword: 'WrongPassword1!', newPassword: 'NewPassword123!' });
    expect(badPw.status).toBe(400);

    const goodPw = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ currentPassword: 'HostPass123!', newPassword: 'NewHostPass123!' });
    expect(goodPw.status).toBe(200);
  });

  it('lists received invitations and records accept/decline responses', async () => {
    const schedRes = await request(app)
      .post('/api/meetings/schedule')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Mobile Sync',
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
        durationMinutes: 30,
        timezone: 'UTC',
        invitees: ['mobileinvitee@faceonn.test'],
      });
    expect(schedRes.status).toBe(201);

    const listRes = await request(app)
      .get('/api/meetings/invitations/received')
      .set('Authorization', `Bearer ${inviteeToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.invitations.length).toBeGreaterThanOrEqual(1);
    const invId = listRes.body.invitations[0].id;

    const acceptRes = await request(app)
      .post(`/api/meetings/invitations/${invId}/respond`)
      .set('Authorization', `Bearer ${inviteeToken}`)
      .send({ status: 'accepted' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.invitation.status).toBe('accepted');
  });

  it('handles notifications, push device registration, and user support tickets', async () => {
    await adminStore.createAnnouncement({
      title: 'Mobile Launch Notice',
      body: 'Welcome to Faceonn Mobile',
      severity: 'info',
      status: 'published',
      target_scope: 'all',
      target_ids: [],
      channels: ['in_app'],
      scheduled_at: null,
      published_at: new Date(),
      expires_at: null,
      created_by: null,
    });

    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${inviteeToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.notifications.length).toBeGreaterThanOrEqual(1);

    const firstId = notifRes.body.notifications[0].id;
    const readRes = await request(app)
      .post(`/api/notifications/${encodeURIComponent(firstId)}/read`)
      .set('Authorization', `Bearer ${inviteeToken}`);
    expect(readRes.status).toBe(200);

    const regDevice = await request(app)
      .post('/api/notifications/devices')
      .set('Authorization', `Bearer ${inviteeToken}`)
      .send({ token: 'fcm-test-token-123', platform: 'android', deviceName: 'Pixel 9' });
    expect(regDevice.status).toBe(201);

    const ticketRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${inviteeToken}`)
      .send({ subject: 'Audio question', description: 'Testing mobile support ticket submission' });
    expect(ticketRes.status).toBe(201);
    expect(ticketRes.body.ticket.ticketNumber).toBeTruthy();

    const listTickets = await request(app)
      .get('/api/support/tickets')
      .set('Authorization', `Bearer ${inviteeToken}`);
    expect(listTickets.status).toBe(200);
    expect(listTickets.body.tickets.length).toBe(1);
  });
});
