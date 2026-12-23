import React from 'react';
import { DeviceEventEmitter, I18nManager, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { syncLayoutDirection } from '../src/i18n/rtl';
import { ActiveConferenceScreen } from '../src/screens/meeting/ActiveConferenceScreen';
import { useAuthStore } from '../src/store/useAuthStore';
import { useDeviceStore } from '../src/store/useDeviceStore';
import { useMeetingStore } from '../src/store/useMeetingStore';
import { usePreferencesStore } from '../src/store/usePreferencesStore';

describe('Mobile PiP lifecycle synchronization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDeviceStore.setState({ isConnected: true });
    usePreferencesStore.setState({ themePreference: 'amoled', autoPipEnabled: true });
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
      pipLifecycle: 'available',
      pipError: null,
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

  it('tracks Android PiP mode transitions and hides host chrome while in PiP', async () => {
    const originalOs = Platform.OS;
    Platform.OS = 'android';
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
              navigation={{ replace: jest.fn(), reset: jest.fn() } as never}
              route={{
                key: 'ActiveConference',
                name: 'ActiveConference',
                params: { roomId: '4829103821', jitsiRoomName: 'faceonn-4829103821' },
              }}
            />
          </SafeAreaProvider>,
        );
      });

      expect(tree!.root.findByProps({ testID: 'conference-host-badge' })).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        DeviceEventEmitter.emit('onPictureInPictureModeChanged', { isInPictureInPictureMode: true });
      });

      expect(useMeetingStore.getState().pipLifecycle).toBe('active');
      expect(tree!.root.findAllByProps({ testID: 'conference-host-badge' })).toHaveLength(0);

      await ReactTestRenderer.act(async () => {
        DeviceEventEmitter.emit('onPictureInPictureModeChanged', { isInPictureInPictureMode: false });
      });

      expect(useMeetingStore.getState().pipLifecycle).toBe('available');
      expect(tree!.root.findByProps({ testID: 'conference-host-badge' })).toBeTruthy();
    } finally {
      Platform.OS = originalOs;
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('subscribes to iOS RNPipEventEmitter and updates pipLifecycle state', async () => {
    const originalOs = Platform.OS;
    const originalEmitter = NativeModules.RNPipEventEmitter;
    Platform.OS = 'ios';
    NativeModules.RNPipEventEmitter = {
      PIP_STATE_CHANGED: 'org.jitsi.meet:features/pip#stateChanged',
      addListener: jest.fn(),
      removeListeners: jest.fn(),
    };
    const emitSpy = jest.spyOn(NativeEventEmitter.prototype, 'addListener');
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
              navigation={{ replace: jest.fn(), reset: jest.fn() } as never}
              route={{
                key: 'ActiveConference',
                name: 'ActiveConference',
                params: { roomId: '4829103821', jitsiRoomName: 'faceonn-4829103821' },
              }}
            />
          </SafeAreaProvider>,
        );
      });

      const pipCall = emitSpy.mock.calls.find(
        call => call[0] === 'org.jitsi.meet:features/pip#stateChanged',
      );
      expect(pipCall).toBeTruthy();
      const listener = pipCall![1] as (evt?: { state?: string; error?: string }) => void;

      await ReactTestRenderer.act(async () => {
        listener({ state: 'active' });
      });
      expect(useMeetingStore.getState().pipLifecycle).toBe('active');

      await ReactTestRenderer.act(async () => {
        listener({ state: 'failed', error: 'PiP unavailable' });
      });
      expect(useMeetingStore.getState().pipLifecycle).toBe('available');
      expect(useMeetingStore.getState().pipError).toBe('PiP unavailable');
    } finally {
      emitSpy.mockRestore();
      NativeModules.RNPipEventEmitter = originalEmitter;
      Platform.OS = originalOs;
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('enforces LTR layout direction for non-RTL languages and RTL only for Arabic', () => {
    const allowSpy = jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {});
    const forceSpy = jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
    const swapSpy = jest.spyOn(I18nManager, 'swapLeftAndRightInRTL').mockImplementation(() => {});

    try {
      expect(syncLayoutDirection('en')).toBe(false);
      expect(allowSpy).toHaveBeenLastCalledWith(false);
      expect(forceSpy).toHaveBeenLastCalledWith(false);
      expect(swapSpy).toHaveBeenLastCalledWith(false);

      expect(syncLayoutDirection('ar')).toBe(true);
      expect(allowSpy).toHaveBeenLastCalledWith(true);
      expect(forceSpy).toHaveBeenLastCalledWith(true);
      expect(swapSpy).toHaveBeenLastCalledWith(true);
    } finally {
      allowSpy.mockRestore();
      forceSpy.mockRestore();
      swapSpy.mockRestore();
    }
  });
});
