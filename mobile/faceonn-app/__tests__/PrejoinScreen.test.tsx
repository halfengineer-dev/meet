import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { PrejoinScreen } from '../src/screens/meeting/PrejoinScreen';
import { ensureMeetingMediaPermissions } from '../src/services/permissionsService';
import { useAuthStore } from '../src/store/useAuthStore';
import { useDeviceStore } from '../src/store/useDeviceStore';
import { useMeetingStore } from '../src/store/useMeetingStore';
import { usePreferencesStore } from '../src/store/usePreferencesStore';

jest.mock('../src/services/permissionsService', () => ({
  ensureMeetingMediaPermissions: jest.fn(async () => ({
    granted: true,
    blocked: [],
    denied: [],
  })),
}));

describe('PrejoinScreen hero camera preview redesign', () => {
  const mockReplace = jest.fn();
  const mockGoBack = jest.fn();
  const mockNavigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (ensureMeetingMediaPermissions as jest.Mock).mockResolvedValue({
      granted: true,
      blocked: [],
      denied: [],
    });

    useDeviceStore.setState({ isConnected: true });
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
    usePreferencesStore.setState({
      preferredAudioOutput: 'auto',
      blurBackground: false,
      alwaysShowPreview: true,
    });
    useMeetingStore.setState({
      role: 'owner',
      isGuest: false,
      prejoinAudioMuted: false,
      prejoinVideoMuted: false,
      prejoinFrontCamera: true,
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

  it('renders large hero camera preview, accesses A/V options from dock pill, and starts meeting', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <PrejoinScreen
              navigation={
                {
                  replace: mockReplace,
                  goBack: mockGoBack,
                  navigate: mockNavigate,
                } as never
              }
              route={{ key: 'Prejoin', name: 'Prejoin', params: { roomId: '4829103821' } }}
            />
          </SafeAreaProvider>,
        );
      });

      const getTexts = () =>
        tree!.root.findAllByType(Text).map(node => {
          const c = node.props.children;
          return Array.isArray(c) ? c.join('') : String(c ?? '');
        });

      const texts = getTexts();
      expect(texts).toContain("Sourav Dwivedi's Meeting");
      expect(texts.some(t => t.includes('482 910 3821'))).toBe(true);
      expect(texts).toContain('Camera Preview • Front Camera');
      expect(texts).toContain('Start Meeting');
      expect(texts).toContain('Always show this preview before joining');
      // Bottom sheet option pills were removed in favor of in-preview pill dock
      expect(texts).not.toContain('Blur Background');
      expect(texts).not.toContain('Audio Settings');

      const blurBtn = tree!.root.findByProps({ testID: 'prejoin-dock-blur-btn' });
      const audioMenuBtn = tree!.root.findByProps({ testID: 'prejoin-dock-audio-btn' });
      const videoMenuBtn = tree!.root.findByProps({ testID: 'prejoin-dock-video-btn' });
      const alwaysShowCheckbox = tree!.root.findByProps({
        testID: 'prejoin-always-show-checkbox',
      });
      const flipBtn = tree!.root.findByProps({ testID: 'prejoin-flip-btn' });
      const startBtn = tree!.root.findByProps({ testID: 'prejoin-start-btn' });

      await ReactTestRenderer.act(async () => {
        blurBtn.props.onPress();
        alwaysShowCheckbox.props.onPress();
        flipBtn.props.onPress();
        audioMenuBtn.props.onPress();
      });

      expect(usePreferencesStore.getState().blurBackground).toBe(true);
      expect(usePreferencesStore.getState().alwaysShowPreview).toBe(false);
      expect(useMeetingStore.getState().prejoinFrontCamera).toBe(false);

      // Select Bluetooth inside the preview pill audio popover
      const btOption = tree!.root.findByProps({ testID: 'prejoin-audio-option-bluetooth' });
      await ReactTestRenderer.act(async () => {
        btOption.props.onPress();
        videoMenuBtn.props.onPress();
      });
      expect(usePreferencesStore.getState().preferredAudioOutput).toBe('bluetooth');

      // Select SD quality & toggle mirror inside preview pill video popover
      const sdOption = tree!.root.findByProps({ testID: 'prejoin-quality-option-sd' });
      const mirrorToggle = tree!.root.findByProps({ testID: 'prejoin-popover-mirror-toggle' });
      await ReactTestRenderer.act(async () => {
        sdOption.props.onPress();
        mirrorToggle.props.onPress();
      });
      expect(usePreferencesStore.getState().videoQuality).toBe('sd');
      expect(usePreferencesStore.getState().mirrorVideo).toBe(false);

      await ReactTestRenderer.act(async () => {
        startBtn.props.onPress();
      });

      expect(mockReplace).toHaveBeenCalledWith('ActiveConference', {
        roomId: '4829103821',
        jitsiRoomName: 'faceonn-4829103821',
      });
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
