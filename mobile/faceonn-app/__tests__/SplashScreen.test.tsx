import React from 'react';
import { Animated, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { SplashScreen } from '../src/screens/auth/SplashScreen';
import { useAuthStore } from '../src/store/useAuthStore';

describe('SplashScreen -> Welcome coordinated transition', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Animated, 'timing').mockImplementation(value => ({
      start: (cb?: (result: { finished: boolean }) => void) => {
        if ('setValue' in value && typeof value.setValue === 'function') {
          (value as Animated.Value).setValue(1);
        }
        cb?.({ finished: true });
      },
      stop: jest.fn(),
      reset: jest.fn(),
    }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const makeProps = () =>
    ({
      navigation: {
        replace: jest.fn(),
        navigate: jest.fn(),
        reset: jest.fn(),
      },
      route: { key: 'Splash-1', name: 'Splash' },
    }) as unknown as React.ComponentProps<typeof SplashScreen>;

  const renderSplash = (props: React.ComponentProps<typeof SplashScreen>) =>
    ReactTestRenderer.create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}>
        <SplashScreen {...props} />
      </SafeAreaProvider>,
    );

  it('replaces with MainTabs when session restores as authenticated', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      restoreSession: jest.fn(async () => {
        useAuthStore.setState({ status: 'authenticated' });
      }),
    });
    const props = makeProps();
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        tree = renderSplash(props);
        await Promise.resolve();
      });
      expect(props.navigation.replace).toHaveBeenCalledWith('MainTabs');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('transitions into Welcome and expands the same bottom sheet into Sign in / Sign up / Join meeting', async () => {
    useAuthStore.setState({
      status: 'unauthenticated',
      restoreSession: jest.fn(async () => {
        throw new Error('Offline');
      }),
    });
    const props = makeProps();
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        tree = renderSplash(props);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(props.navigation.replace).not.toHaveBeenCalled();

      const getTexts = () =>
        tree!.root.findAllByType(Text).map(n => {
          const c = n.props.children;
          return Array.isArray(c) ? c.join('') : String(c ?? '');
        });

      expect(getTexts()).toContain('Welcome');
      expect(getTexts()).toContain('Sign in');
      expect(getTexts()).toContain('Sign up');
      expect(getTexts()).toContain('Join meeting');

      // Expand into Sign in inside the same bottom sheet
      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Sign in' }).props.onPress();
      });
      expect(getTexts()).toContain('Continue with Google');
      expect(getTexts()).toContain('Continue with Apple');

      // Collapse back to Welcome options
      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Collapse sheet' }).props.onPress();
      });
      expect(getTexts()).not.toContain('Continue with Google');

      // Expand into Join meeting
      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Join meeting' }).props.onPress();
      });
      expect(getTexts()).toContain('Continue to Prejoin');

      // Settings opens AppSettings
      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'App Settings' }).props.onPress();
      });
      expect(props.navigation.navigate).toHaveBeenCalledWith('AppSettings');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
