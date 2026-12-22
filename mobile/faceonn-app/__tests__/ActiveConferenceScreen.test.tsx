import React from 'react';
import { Animated, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import globalI18next from 'i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { ActiveConferenceScreen } from '../src/screens/meeting/ActiveConferenceScreen';
import { MeetingEndedScreen } from '../src/screens/meeting/MeetingEndedScreen';
import { VideoSettingsScreen } from '../src/screens/profile/VideoSettingsScreen';
import { useAuthStore } from '../src/store/useAuthStore';
import { useDeviceStore } from '../src/store/useDeviceStore';
import { useMeetingStore } from '../src/store/useMeetingStore';
import { usePreferencesStore } from '../src/store/usePreferencesStore';

describe('ActiveConferenceScreen theme & 5s toolbar auto-hide', () => {
  const mockReplace = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useDeviceStore.setState({ isConnected: true });
    usePreferencesStore.setState({ themePreference: 'amoled' });
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'u-1',
        name: 'Sourav Dwivedi',
        email: 'sourav@faceonn.com',
        avatarUrl: null,
        emailVerified: true,
        role: 'user',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      },
    });
    useMeetingStore.setState({
      role: 'owner',
      isGuest: false,
      jitsiToken: 'jwt-token',
      prejoinAudioMuted: false,
      prejoinVideoMuted: false,
      activeMeeting: {
        id: 'm-1',
        roomId: '4829103821',
        title: "Sourav Dwivedi's Meeting",
        ownerId: 'u-1',
        status: 'active',
        seriesStatus: 'active',
        scheduledAt: null,
        durationMinutes: 60,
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
        audioType: 'voip',
        autoRecording: 'none',
        registrationRequired: false,
        alternativeHostIds: [],
        endedAt: null,
        expiresAt: null,
        hasPasscode: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        settings: {
          passcodeEnabled: false,
          waitingRoomEnabled: false,
          joinBeforeHost: false,
          hostVideoEnabled: true,
          participantVideoEnabled: true,
          muteOnEntry: false,
          allowScreenSharing: true,
          allowChat: true,
          requireAuthentication: false,
        },
      },
      activeSession: {
        id: 's-1',
        meetingId: 'm-1',
        occurrenceId: 'o-1',
        jitsiRoomName: 'faceonn-4829103821',
        status: 'active',
        startedAt: '2026-01-01T00:00:00.000Z',
        endedAt: null,
      },
    });
  });

  it('passes 5s auto-hide toolbarConfig & AMOLED Faceonn theme and syncs host pill visibility', async () => {
    jest.useFakeTimers();
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <ActiveConferenceScreen
              navigation={{ replace: mockReplace } as never}
              route={{
                key: 'ActiveConference',
                name: 'ActiveConference',
                params: { roomId: '4829103821', jitsiRoomName: 'faceonn-4829103821' },
              }}
            />
          </SafeAreaProvider>,
        );
      });

      const jitsiNode = tree!.root.findByType('JitsiMeeting' as never);
      expect(jitsiNode.props.config.toolbarConfig).toMatchObject({
        alwaysVisible: false,
        initialTimeout: 5000,
        timeout: 5000,
      });
      expect(jitsiNode.props.config.faceonnTheme).toMatchObject({
        mode: 'dark',
        isAmoled: true,
        background: '#000000',
        roomId: '4829103821',
        meetingTitle: "Sourav Dwivedi's Meeting",
      });

      const animatedViews = tree!.root.findAllByType(Animated.View);
      const hostOverlay = animatedViews.find(
        v => v.props.pointerEvents === 'auto' || v.props.pointerEvents === 'none',
      );
      expect(hostOverlay?.props.pointerEvents).toBe('auto');

      // Advance 5 seconds -> chrome auto-hides
      await ReactTestRenderer.act(async () => {
        await jest.advanceTimersByTimeAsync(5300);
      });
      expect(hostOverlay?.props.pointerEvents).toBe('none');

      // Tap screen brings controls back -> onToolboxVisibilityChanged(true)
      await ReactTestRenderer.act(async () => {
        jitsiNode.props.eventListeners.onToolboxVisibilityChanged({ visible: true });
      });
      expect(hostOverlay?.props.pointerEvents).toBe('auto');

      // Another 5 seconds -> hides again
      await ReactTestRenderer.act(async () => {
        await jest.advanceTimersByTimeAsync(5300);
      });
      expect(hostOverlay?.props.pointerEvents).toBe('none');

      // Screen-sharing failure or PiP failure must NOT end the active meeting
      await ReactTestRenderer.act(async () => {
        jitsiNode.props.eventListeners.onScreenShareStateChanged({
          state: 'failed',
          error: 'Screen sharing permission was denied or cancelled. You remain in the meeting.',
        });
        jitsiNode.props.eventListeners.onPipStateChanged({
          state: 'available',
          error: null,
        });
      });

      expect(useMeetingStore.getState().screenShareLifecycle).toBe('failed');
      expect(mockReplace).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});

describe('VideoSettingsScreen Auto-PiP preference', () => {
  it('persists Automatic Picture-in-Picture toggle', async () => {
    usePreferencesStore.setState({ autoPipEnabled: true });
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <VideoSettingsScreen
              navigation={{ goBack: jest.fn() } as never}
              route={{ key: 'VideoSettings', name: 'VideoSettings' } as never}
            />
          </SafeAreaProvider>,
        );
      });

      const pipSwitch = tree!.root.findByProps({ testID: 'auto-pip-switch' });
      expect(pipSwitch.props.value).toBe(true);

      await ReactTestRenderer.act(async () => {
        pipSwitch.props.onValueChange(false);
      });
      expect(usePreferencesStore.getState().autoPipEnabled).toBe(false);
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});

describe('MeetingEndedScreen i18n isolation & brand header', () => {
  it('renders Faceonn logo header and translated labels even if global i18next is overwritten by Jitsi SDK', async () => {
    // Simulate Jitsi SDK overwriting global i18next singleton with its own namespace
    await globalI18next.init({
      lng: 'en',
      resources: { en: { main: { unrelated: 'jitsi' } } },
      defaultNS: 'main',
    });

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <MeetingEndedScreen
              navigation={{ replace: jest.fn(), reset: jest.fn() } as never}
              route={{
                key: 'MeetingEnded',
                name: 'MeetingEnded',
                params: {
                  roomId: '147-t69-ak5',
                  title: "Demo user's Meeting",
                  durationSeconds: 12,
                  peakParticipants: 2,
                  endedReason: 'left',
                  canRejoin: true,
                },
              }}
            />
          </SafeAreaProvider>,
        );
      });

      const header = tree!.root.findByProps({ testID: 'meeting-ended-brand-header' });
      expect(header).toBeTruthy();

      const texts = tree!.root.findAllByType(Text).map(node => {
        const c = node.props.children;
        return Array.isArray(c) ? c.join('') : String(c ?? '');
      });

      expect(texts).toContain('Faceonn');
      expect(texts).toContain('Meeting Ended');
      expect(texts).toContain('Duration');
      expect(texts).toContain('Participants');
      expect(texts).toContain('Rejoin Meeting');
      expect(texts).toContain('Return to Dashboard');
      expect(texts).not.toContain('conference.meetingEnded');
      expect(texts).not.toContain('conference.duration');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
