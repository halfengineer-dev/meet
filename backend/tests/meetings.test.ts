import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createHttpServer } from '../src/server/http';
import { userRepository } from '../src/db/repositories/user-repository';
import { sessionRepository } from '../src/db/repositories/session-repository';
import { meetingRepository } from '../src/db/repositories/meeting-repository';
import { occurrenceRepository } from '../src/db/repositories/occurrence-repository';
import { meetingSessionRepository } from '../src/db/repositories/meeting-session-repository';
import { authService } from '../src/auth/auth-service';

describe('Meeting Authorization API', () => {
  const app = createHttpServer();

  let userA: { token: string; id: string; email: string };
  let userB: { token: string; id: string; email: string };

  beforeEach(async () => {
    await meetingSessionRepository.clearAll();
    await occurrenceRepository.clearAll();
    await meetingRepository.clearAll();
    await sessionRepository.clearAll();
    await userRepository.clearAll();

    // Onboard & log in User A (Meeting Host)
    await authService.onboardUserByAdmin({
      name: 'User A',
      email: 'userA@example.com',
      password: 'Password123!',
    });
    const resA = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'userA@example.com',
        password: 'Password123!',
      });
    userA = { token: resA.body.accessToken, id: resA.body.user.id, email: resA.body.user.email };

    // Onboard & log in User B (Attendee)
    await authService.onboardUserByAdmin({
      name: 'User B',
      email: 'userB@example.com',
      password: 'Password123!',
    });
    const resB = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'userB@example.com',
        password: 'Password123!',
      });
    userB = { token: resB.body.accessToken, id: resB.body.user.id, email: resB.body.user.email };
  });

  describe('Meeting Creation: POST /api/meetings', () => {
    it('rejects meeting creation without authentication (returns 401)', async () => {
      const res = await request(app)
        .post('/api/meetings')
        .send({ title: 'Unauthenticated Meeting' });

      expect(res.status).toBe(401);
    });

    it('rejects meeting creation with invalid token (returns 401)', async () => {
      const res = await request(app)
        .post('/api/meetings')
        .set('Authorization', 'Bearer invalid-token')
        .send({ title: 'Invalid Token Meeting' });

      expect(res.status).toBe(401);
    });

    it('creates meeting for authenticated user with server-derived ownerId and moderator Jitsi JWT', async () => {
      const res = await request(app)
        .post('/api/meetings')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ title: 'Faceonn Sprint Review' });

      expect(res.status).toBe(201);
      expect(res.body.meeting).toBeDefined();
      expect(res.body.meeting.title).toBe('Faceonn Sprint Review');
      expect(res.body.meeting.ownerId).toBe(userA.id); // Derived server-side!
      expect(res.body.role).toBe('owner');
      expect(res.body.token).toBeDefined();

      // Inspect decoded Jitsi JWT token (scoped to isolated session room!)
      const decoded: any = jwt.decode(res.body.token);
      expect(res.body.session.jitsiRoomName).toContain(res.body.meeting.roomId);
      expect(decoded.room).toBe(res.body.session.jitsiRoomName);
      expect(decoded.context.user.id).toBe(userA.id);
      expect(decoded.context.user.moderator).toBe(true); // Host is moderator!
    });

    it('ignores client-supplied ownerId and strictly enforces authenticated session identity', async () => {
      const res = await request(app)
        .post('/api/meetings')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({
          title: 'Spoof Attempt Meeting',
          ownerId: userA.id, // Client tries to spoof User A as owner
        });

      expect(res.status).toBe(201);
      expect(res.body.meeting.ownerId).toBe(userB.id); // Server forces userB!
      expect(res.body.meeting.ownerId).not.toBe(userA.id);
    });
  });

  describe('Meeting Joining & Jitsi Token Acquisition', () => {
    let meetingRoomId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/meetings')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ title: 'Faceonn Team Call' });
      meetingRoomId = res.body.meeting.roomId;
    });

    it('rejects joining or token request without authentication (returns 401)', async () => {
      const res = await request(app)
        .get(`/api/meetings/${meetingRoomId}/token`);

      expect(res.status).toBe(401);
    });

    it('authorizes host with moderator privileges in Jitsi JWT', async () => {
      const res = await request(app)
        .get(`/api/meetings/${meetingRoomId}/token`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(200);
      expect(res.body.role).toBe('owner');

      const decoded: any = jwt.decode(res.body.token);
      expect(decoded.context.user.moderator).toBe(true);
    });

    it('authorizes regular participant with participant role and non-moderator Jitsi JWT', async () => {
      const res = await request(app)
        .get(`/api/meetings/${meetingRoomId}/token`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(200);
      expect(res.body.role).toBe('participant');

      const decoded: any = jwt.decode(res.body.token);
      expect(decoded.context.user.id).toBe(userB.id);
      expect(decoded.context.user.moderator).toBe(false); // User B is not moderator!
    });

    it('lists only meetings owned by or joined by the authenticated user', async () => {
      const resA = await request(app)
        .get('/api/meetings')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(resA.status).toBe(200);
      expect(resA.body.meetings.length).toBe(1);
      expect(resA.body.meetings[0].roomId).toBe(meetingRoomId);

      // User B hasn't joined yet
      const resB = await request(app)
        .get('/api/meetings')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(resB.status).toBe(200);
      expect(resB.body.meetings.length).toBe(0);
    });
  });

  describe('Admin Chat Visibility Control & Pre-Call TURN Endpoint', () => {
    it('reflects Admin Panel in_meeting_chat flag inside minted Jitsi JWTs', async () => {
      const { configService } = await import('../src/admin/config-service');

      // Default: in_meeting_chat is disabled (hidden in production)
      const createRes1 = await request(app)
        .post('/api/meetings')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ title: 'Chat Hidden Call' });

      expect(createRes1.status).toBe(201);
      const hiddenJwt: any = jwt.decode(createRes1.body.token);
      expect(hiddenJwt.context.features['in-meeting-chat']).toBe(false);
      expect(hiddenJwt.context.features['send-groupchat']).toBe(false);

      // Admin turns in_meeting_chat visible
      await configService.updateFeatureFlag('in_meeting_chat', { enabledGlobally: true }, userA.id);

      const createRes2 = await request(app)
        .post('/api/meetings')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ title: 'Chat Visible Call' });

      expect(createRes2.status).toBe(201);
      const visibleJwt: any = jwt.decode(createRes2.body.token);
      expect(visibleJwt.context.features['in-meeting-chat']).toBe(true);
      expect(visibleJwt.context.features['send-groupchat']).toBe(true);
      expect(visibleJwt.context.features['send-private-message']).toBe(true);

      // Admin hides in_meeting_chat again -> existing meeting join mints false
      await configService.updateFeatureFlag('in_meeting_chat', { enabledGlobally: false }, userA.id);

      const rejoinRes = await request(app)
        .get(`/api/meetings/${createRes2.body.meeting.roomId}/token`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(rejoinRes.status).toBe(200);
      const hiddenAgainJwt: any = jwt.decode(rejoinRes.body.token);
      expect(hiddenAgainJwt.context.features['in-meeting-chat']).toBe(false);
    });

    it('serves TURN/STUN ICE configuration for pre-call connectivity checks', async () => {
      const iceRes = await request(app).get('/api/meetings/turn-config');
      expect(iceRes.status).toBe(200);
      expect(Array.isArray(iceRes.body.iceServers)).toBe(true);
      expect(iceRes.body.iceServers.length).toBeGreaterThan(0);
    });
  });
});
