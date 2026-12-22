import { getEnvConfig, setDevelopmentApiBaseUrl } from '@/config/env';
import { useMeetingStore } from '@/store/useMeetingStore';

describe('Environment Config & Meeting Store', () => {
  afterEach(() => {
    setDevelopmentApiBaseUrl(null);
    useMeetingStore.getState().clearActiveMeeting();
  });

  it('always resolves HTTPS faceonn.com endpoints by default', () => {
    const env = getEnvConfig();
    expect(env.apiBaseUrl).toBe('https://faceonn.com');
    expect(env.jitsiServerUrl).toBe('https://faceonn.com');
    expect(env.appScheme).toBe('faceonn');
  });

  it('tracks active meeting session and clears sensitive credentials on leave', () => {
    useMeetingStore.getState().setActiveJoinResult({
      meeting: {
        id: 'm1',
        roomId: 'abc-def-ghi',
        title: 'Design Review',
        ownerId: 'u1',
        status: 'active',
        seriesStatus: 'active',
        scheduledAt: null,
        durationMinutes: 30,
        timezone: 'UTC',
        description: null,
        isScheduled: false,
        meetingType: 'instant',
        recurrenceSeriesId: null,
        recurrenceType: 'none',
        recurrenceRule: null,
        recurrenceEndAt: null,
        recurrenceCount: null,
        joinBeforeHostMinutes: 0,
        audioType: 'computer',
        autoRecording: 'none',
        registrationRequired: false,
        alternativeHostIds: [],
        endedAt: null,
        expiresAt: null,
        settings: {
          passcodeEnabled: false,
          waitingRoomEnabled: false,
          joinBeforeHost: true,
          hostVideoEnabled: true,
          participantVideoEnabled: true,
          muteOnEntry: false,
          allowScreenSharing: true,
          allowChat: true,
          requireAuthentication: false,
        },
        hasPasscode: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      occurrence: {
        id: 'o1',
        meetingId: 'm1',
        occurrenceNumber: 1,
        scheduledAt: new Date().toISOString(),
        scheduledEndAt: new Date().toISOString(),
        actualStartedAt: null,
        actualEndedAt: null,
        status: 'active',
        sessionId: 's1',
        startedByUserId: 'u1',
        endedByUserId: null,
      },
      session: {
        id: 's1',
        meetingId: 'm1',
        occurrenceId: 'o1',
        jitsiRoomName: 'faceonn-abc-def-ghi-1234567890',
        status: 'active',
        startedAt: new Date().toISOString(),
        endedAt: null,
      },
      token: 'signed-jitsi-jwt',
      role: 'owner',
    });

    expect(useMeetingStore.getState().activeSession?.jitsiRoomName).toBe(
      'faceonn-abc-def-ghi-1234567890',
    );
    expect(useMeetingStore.getState().jitsiToken).toBe('signed-jitsi-jwt');

    useMeetingStore.getState().clearActiveMeeting();
    expect(useMeetingStore.getState().jitsiToken).toBeNull();
    expect(useMeetingStore.getState().activeSession).toBeNull();
  });
});
