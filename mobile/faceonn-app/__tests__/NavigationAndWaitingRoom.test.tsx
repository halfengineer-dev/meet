import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { normalizePublicMeetingInfo } from '../src/api/meetingService';
import { FloatingTabBar } from '../src/components/navigation/FloatingTabBar';
import {
  TabBarScrollProvider,
  useOptionalTabBarScroll,
} from '../src/components/navigation/TabBarScrollContext';

describe('PublicMeetingInfo normalization for WaitingRoom', () => {
  it('maps backend resolutionStatus, id, passcodeEnabled, and requireAuthentication', () => {
    const normalized = normalizePublicMeetingInfo({
      exists: true,
      resolutionStatus: 'waiting_for_host',
      status: 'scheduled',
      id: 'mtg-99',
      roomId: 'c3h-vuh-gvc',
      title: "Demo user's Meeting",
      passcodeEnabled: true,
      requireAuthentication: true,
      isOwner: true,
    } as never);

    expect(normalized.status).toBe('waiting_for_host');
    expect(normalized.meetingId).toBe('mtg-99');
    expect(normalized.requiresPasscode).toBe(true);
    expect(normalized.requiresAuthentication).toBe(true);
    expect(normalized.isHost).toBe(true);
  });
});

describe('FloatingTabBar scroll minimize & expand animation', () => {
  it('minimizes on scroll down and expands on tapping mini capsule or scrolling up', async () => {
    const scrollRef: { current: ReturnType<typeof useOptionalTabBarScroll> } = {
      current: null,
    };

    function ScrollProbe() {
      scrollRef.current = useOptionalTabBarScroll();
      return <View />;
    }

    const mockNavigation = {
      emit: jest.fn(() => ({ defaultPrevented: false })),
      navigate: jest.fn(),
    } as never;

    const mockState = {
      index: 0,
      key: 'tabs',
      routeNames: ['HomeTab', 'MeetingsTab'],
      routes: [
        { key: 'home-k', name: 'HomeTab' },
        { key: 'mtg-k', name: 'MeetingsTab' },
      ],
      stale: false,
      type: 'tab',
      history: [],
    } as never;

    const mockDescriptors = {
      'home-k': {
        route: { key: 'home-k', name: 'HomeTab' },
        options: {
          title: 'Home',
          tabBarIcon: ({ color }: { color: string }) => <Text style={{ color }}>H</Text>,
        },
        navigation: mockNavigation,
        render: () => null,
      },
      'mtg-k': {
        route: { key: 'mtg-k', name: 'MeetingsTab' },
        options: {
          title: 'Meetings',
          tabBarIcon: ({ color }: { color: string }) => <Text style={{ color }}>M</Text>,
        },
        navigation: mockNavigation,
        render: () => null,
      },
    } as never;

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <TabBarScrollProvider>
              <ScrollProbe />
              <FloatingTabBar
                state={mockState}
                descriptors={mockDescriptors}
                navigation={mockNavigation}
                insets={{ top: 47, left: 0, right: 0, bottom: 34 }}
              />
            </TabBarScrollProvider>
          </SafeAreaProvider>,
        );
      });

      expect(scrollRef.current?.minimized).toBe(false);

      // Scroll down past threshold -> bar minimizes and docks "+"
      await ReactTestRenderer.act(async () => {
        scrollRef.current?.reportScrollY(15);
        scrollRef.current?.reportScrollY(64);
      });
      expect(scrollRef.current?.minimized).toBe(true);

      // Tap mini capsule -> expands back
      const miniPill = tree!.root.findByProps({ testID: 'floating-tab-expand-pill' });
      await ReactTestRenderer.act(async () => {
        miniPill.props.onPress();
      });
      expect(scrollRef.current?.minimized).toBe(false);

      // Scroll down again then scroll back up -> expands cleanly
      await ReactTestRenderer.act(async () => {
        scrollRef.current?.reportScrollY(20);
        scrollRef.current?.reportScrollY(80);
      });
      expect(scrollRef.current?.minimized).toBe(true);

      await ReactTestRenderer.act(async () => {
        scrollRef.current?.reportScrollY(40);
      });
      expect(scrollRef.current?.minimized).toBe(false);
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
