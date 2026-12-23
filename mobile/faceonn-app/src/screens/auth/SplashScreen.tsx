import React, { useEffect, useState } from 'react';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import { WelcomeExperience } from '@/components/auth/WelcomeExperience';

type Props = StackScreenProps<RootStackParamList, 'Splash'>;

const RESTORE_TIMEOUT_MS = 5000;

/**
 * Coordinates cold-launch session restore with the seamless shared-element
 * Launch -> Welcome logo transition and expandable Sign In / Sign Up / Join bottom sheet.
 */
export function SplashScreen({ navigation }: Props) {
  const restoreSession = useAuthStore(state => state.restoreSession);
  const [readyToReveal, setReadyToReveal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<void>(resolve => {
      timeoutId = setTimeout(resolve, RESTORE_TIMEOUT_MS);
    });

    const bootstrap = async () => {
      await Promise.race([
        restoreSession().catch(() => undefined),
        timeoutPromise,
      ]);

      if (cancelled) {
        return;
      }

      const pendingDeepLink = useMeetingStore.getState().pendingDeepLink;
      const authState = useAuthStore.getState();

      if (pendingDeepLink) {
        useMeetingStore.getState().setPendingDeepLink(null);
        if (authState.status === 'authenticated') {
          navigation.reset({
            index: 1,
            routes: [
              { name: 'MainTabs' },
              { name: 'WaitingRoom', params: pendingDeepLink },
            ],
          });
          return;
        }
        navigation.replace('WaitingRoom', pendingDeepLink);
        return;
      }

      if (authState.status === 'authenticated') {
        navigation.replace('MainTabs');
        return;
      }

      setReadyToReveal(true);
    };

    bootstrap();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    };
  }, [navigation, restoreSession]);

  return (
    <WelcomeExperience
      mode="animated"
      readyToReveal={readyToReveal}
      onAuthenticated={() => navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] })}
      onWaitingRoom={params => navigation.navigate('WaitingRoom', params)}
      onForgotPassword={email => navigation.navigate('ForgotPassword', { email })}
      onOpenSettings={() => navigation.navigate('AppSettings')}
    />
  );
}
