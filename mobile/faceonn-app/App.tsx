import React, { useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import '@/i18n';
import { queryClient } from '@/api/queryClient';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { MorphZoomProvider } from '@/components/morph';
import { RootNavigator } from '@/navigation/RootNavigator';
import { useDeviceStore } from '@/store/useDeviceStore';
import { notificationManager } from '@/services/notificationManager';

export default function App() {
  const setNetworkState = useDeviceStore(state => state.setNetworkState);

  useEffect(() => {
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
    <GestureHandlerRootView style={styles.root}>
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
