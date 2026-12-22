import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import Clipboard from '@react-native-clipboard/clipboard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { HomeScreen } from '../src/screens/home/HomeScreen';
import { useTheme } from '../src/theme/useTheme';
import { usePreferencesStore } from '../src/store/usePreferencesStore';
import { useAuthStore } from '../src/store/useAuthStore';
import { meetingService } from '../src/api/meetingService';
import { notificationService } from '../src/api/notificationService';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

function ThemeProbe() {
  const theme = useTheme();
  return (
    <View testID="theme-probe" style={{ backgroundColor: theme.colors.background }}>
      <Text testID="theme-variant">{theme.variant}</Text>
      <Text testID="theme-bg">{theme.colors.background}</Text>
      <Text testID="theme-tab">{theme.colors.tabBarBg}</Text>
    </View>
  );
}

describe('Theme system (Light, Dark, AMOLED)', () => {
  it('applies light, dark, and true #000000 AMOLED theme variants', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        usePreferencesStore.setState({ themePreference: 'light' });
        tree = ReactTestRenderer.create(<ThemeProbe />);
      });

      expect(tree!.root.findByProps({ testID: 'theme-variant' }).props.children).toBe('light');
      expect(tree!.root.findByProps({ testID: 'theme-bg' }).props.children).toBe('#FFFFFF');

      await ReactTestRenderer.act(async () => {
        usePreferencesStore.setState({ themePreference: 'dark' });
      });
      expect(tree!.root.findByProps({ testID: 'theme-variant' }).props.children).toBe('dark');
      expect(tree!.root.findByProps({ testID: 'theme-bg' }).props.children).toBe('#0B111E');

      await ReactTestRenderer.act(async () => {
        usePreferencesStore.setState({ themePreference: 'amoled' });
      });
      expect(tree!.root.findByProps({ testID: 'theme-variant' }).props.children).toBe('amoled');
      expect(tree!.root.findByProps({ testID: 'theme-bg' }).props.children).toBe('#000000');
      expect(tree!.root.findByProps({ testID: 'theme-tab' }).props.children).toBe('#000000');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});

describe('HomeScreen redesign', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'u-1',
        name: 'Emma Watson',
        email: 'emma@faceonn.com',
        avatarUrl: null,
        emailVerified: true,
        role: 'user',
        status: 'active',
        pmi: '7392910428',
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      },
    });
    jest.spyOn(meetingService, 'listUpcomingMeetings').mockResolvedValue([
      {
        id: 'm-1',
        roomId: '4829103821',
        title: 'Weekly Team Catch-up',
        ownerId: 'u-1',
        status: 'scheduled',
        seriesStatus: 'active',
        scheduledAt: new Date().toISOString(),
        durationMinutes: 45,
        timezone: 'UTC',
        description: null,
        isScheduled: true,
        meetingType: 'scheduled',
        recurrenceSeriesId: null,
        recurrenceType: 'none',
        recurrenceRule: null,
        recurrenceEndAt: null,
        recurrenceCount: null,
        joinBeforeHostMinutes: 5,
        audioType: 'both',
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
          joinBeforeHost: true,
          hostVideoEnabled: true,
          participantVideoEnabled: true,
          muteOnEntry: false,
          allowScreenSharing: true,
          allowChat: true,
          requireAuthentication: false,
        },
      },
    ]);
    jest.spyOn(meetingService, 'listPastMeetings').mockResolvedValue([]);
    jest.spyOn(notificationService, 'listNotifications').mockResolvedValue({
      notifications: [],
      unreadCount: 1,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders redesigned HomeScreen in AMOLED mode and copies PMI link', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        usePreferencesStore.setState({ themePreference: 'amoled' });
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <QueryClientProvider client={queryClient}>
              <HomeScreen />
            </QueryClientProvider>
          </SafeAreaProvider>,
        );
      });
      await ReactTestRenderer.act(async () => {
        await new Promise<void>(resolve => setTimeout(resolve, 120));
      });

      const texts = tree!.root.findAllByType(Text).map(n => {
        const c = n.props.children;
        return Array.isArray(c) ? c.join('') : String(c ?? '');
      });

      expect(texts).toContain('Weekly Team Catch-up');
      expect(texts.some(str => str.includes('739 291 0428'))).toBe(true);

      const copyBtn = tree!.root.findByProps({ children: 'Copy Link' });
      await ReactTestRenderer.act(async () => {
        copyBtn.props.onPress();
      });
      expect(Clipboard.setString).toHaveBeenCalledWith('https://faceonn.com/7392910428');
    } finally {
      queryClient.clear();
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
