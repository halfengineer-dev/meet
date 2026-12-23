import React, { useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LogBox, StyleSheet } from 'react-native';
import '@/i18n';
import { queryClient } from '@/api/queryClient';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { MorphZoomProvider } from '@/components/morph';
import { RootNavigator } from '@/navigation/RootNavigator';
import { useDeviceStore } from '@/store/useDeviceStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { notificationManager } from '@/services/notificationManager';

export default function App() {
  const setNetworkState = useDeviceStore(state => state.setNetworkState);
  const language = usePreferencesStore(state => state.language);

  useEffect(() => {
    LogBox?.ignoreLogs?.([
      '[xmpp:StropheErrorHandler]',
      'get STUN/TURN credentials (extdisco',
      'Failed to load sound',
      'BridgeChannel has not been initialized',
      'InteractionManager has been deprecated',
      'Sending `onAnimatedValueUpdate` with no listeners registered',
    ]);
    notificationManager.ensureChannels().catch(() => {});

    const unsubscribe = NetInfo.addEventListener(state => {
      setNetworkState({
        isConnected: Boolean(state.isConnected),
        isInternetReachable: state.isInternetReachable ?? Boolean(state.isConnected),
        connectionType: state.type,
      });
    });
    return () => unsubscribe();
  }, [setNetworkState]);

  return (
    <GestureHandlerRootView
      style={[styles.root, { direction: language === 'ar' ? 'rtl' : 'ltr' }]}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <MorphZoomProvider>
              <RootNavigator />
            </MorphZoomProvider>
          </QueryClientProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
