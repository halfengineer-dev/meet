import React from 'react';
import { Animated, Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { WelcomeExperience } from '../src/components/auth/WelcomeExperience';
import { authService } from '../src/api/authService';
import { meetingService } from '../src/api/meetingService';
import { useAuthStore } from '../src/store/useAuthStore';

describe('Welcome expandable bottom sheet (Sign In, Sign Up, Join Meeting)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      sessionError: null,
    });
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

  it('expands Sign in with Email/Password, Google, Apple only and authenticates', async () => {
    const onAuthenticated = jest.fn();
    const loginSpy = jest.spyOn(authService, 'login').mockResolvedValue({
      user: {
        id: 'u-1',
        name: 'Emma Watson',
        email: 'emma@faceonn.com',
        avatarUrl: null,
        emailVerified: true,
        role: 'user',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      },
      accessToken: 'token-123',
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
            <WelcomeExperience
              mode="settled"
              onAuthenticated={onAuthenticated}
              onWaitingRoom={jest.fn()}
              onForgotPassword={jest.fn()}
              onOpenSettings={jest.fn()}
            />
          </SafeAreaProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Sign in' }).props.onPress();
      });

      const texts = tree!.root.findAllByType(Text).map(n => {
        const c = n.props.children;
        return Array.isArray(c) ? c.join('') : String(c ?? '');
      });
      expect(texts).toContain('Work Email');
      expect(texts).toContain('Password');
      expect(texts).toContain('Continue with Google');
      expect(texts).toContain('Continue with Apple');

      const inputs = tree!.root.findAllByType(TextInput);
      expect(inputs.length).toBe(2);

      await ReactTestRenderer.act(async () => {
        inputs[0].props.onChangeText('emma@faceonn.com');
        inputs[1].props.onChangeText('SecurePass123');
      });

      const submitBtn = tree!.root.findByProps({ accessibilityLabel: 'Sign In' });
      await ReactTestRenderer.act(async () => {
        submitBtn.props.onPress();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(loginSpy).toHaveBeenCalledWith('emma@faceonn.com', 'SecurePass123');
      expect(onAuthenticated).toHaveBeenCalled();
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('expands Join meeting from the same bottom sheet and navigates to WaitingRoom', async () => {
    const onWaitingRoom = jest.fn();
    const infoSpy = jest.spyOn(meetingService, 'getPublicInfo').mockResolvedValue({
      roomId: 'abc-def-ghi',
      title: 'Design Sync',
      status: 'scheduled',
      meetingType: 'scheduled',
      hasPasscode: false,
      waitingRoomEnabled: false,
      requireAuthentication: false,
      hostPresent: false,
      isExpired: false,
    } as never);

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <WelcomeExperience
              mode="settled"
              onAuthenticated={jest.fn()}
              onWaitingRoom={onWaitingRoom}
              onForgotPassword={jest.fn()}
              onOpenSettings={jest.fn()}
            />
          </SafeAreaProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Join meeting' }).props.onPress();
      });

      const inputs = tree!.root.findAllByType(TextInput);
      expect(inputs.length).toBe(3);

      await ReactTestRenderer.act(async () => {
        inputs[0].props.onChangeText('abc-def-ghi');
        inputs[1].props.onChangeText('Guest Alex');
      });

      const joinBtn = tree!.root.findByProps({ accessibilityLabel: 'Continue to Prejoin' });
      await ReactTestRenderer.act(async () => {
        joinBtn.props.onPress();
        await Promise.resolve();
      });

      expect(infoSpy).toHaveBeenCalledWith('abc-def-ghi');
      expect(onWaitingRoom).toHaveBeenCalledWith({
        roomId: 'abc-def-ghi',
        passcode: undefined,
      });
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('expands Sign up matching email + Apple + Google only and advances on Continue', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}>
            <WelcomeExperience
              mode="settled"
              onAuthenticated={jest.fn()}
              onWaitingRoom={jest.fn()}
              onForgotPassword={jest.fn()}
              onOpenSettings={jest.fn()}
            />
          </SafeAreaProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Sign up' }).props.onPress();
      });

      const getTexts = () =>
        tree!.root.findAllByType(Text).map(n => {
          const c = n.props.children;
          return Array.isArray(c) ? c.join('') : String(c ?? '');
        });

      const initialTexts = getTexts();
      expect(initialTexts).toContain('ENTER YOUR EMAIL ADDRESS');
      expect(initialTexts).toContain('Continue');
      expect(initialTexts).toContain('OR SELECT YOUR SIGN UP METHOD');
      expect(initialTexts).toContain('Continue with Apple');
      expect(initialTexts).toContain('Continue with Google');
      expect(initialTexts).not.toContain('Continue with SSO');
      expect(initialTexts).not.toContain('Continue with Facebook');
      expect(initialTexts).not.toContain('Continue with Microsoft');

      const emailInput = tree!.root.findByProps({ accessibilityLabel: 'Email' });
      await ReactTestRenderer.act(async () => {
        emailInput.props.onChangeText('alex@faceonn.com');
      });

      await ReactTestRenderer.act(async () => {
        tree!.root.findByProps({ accessibilityLabel: 'Continue' }).props.onPress();
      });

      const step2Texts = getTexts();
      expect(step2Texts).toContain('alex@faceonn.com');
      expect(step2Texts).toContain('Create Account');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
