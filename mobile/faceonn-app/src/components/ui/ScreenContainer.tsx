import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControlProps,
  ScrollView,
  StatusBar,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { useOptionalTabBarScroll, FLOATING_TAB_CLEARANCE } from '@/components/navigation/TabBarScrollContext';
import { useTheme } from '@/theme/useTheme';
import { OfflineBanner } from './OfflineBanner';

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  header?: React.ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

export function ScreenContainer({
  children,
  scroll = false,
  keyboardAware = false,
  edges = ['top', 'left', 'right'],
  style,
  contentContainerStyle,
  header,
  refreshControl,
}: ScreenContainerProps) {
  const theme = useTheme();
  const tabScroll = useOptionalTabBarScroll();
  const bottomPad = tabScroll
    ? Math.max(theme.spacing.xxl, FLOATING_TAB_CLEARANCE)
    : theme.spacing.xxl;

  const inner = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={tabScroll?.handleScroll}
      refreshControl={refreshControl}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingHorizontal: theme.spacing.md, paddingBottom: bottomPad },
        contentContainerStyle,
      ]}>
      <View style={[styles.responsiveWrap, { maxWidth: theme.sizes.maxContentWidth }]}>
        {children}
      </View>
    </ScrollView>
  ) : (
    <View style={[styles.flex, { paddingHorizontal: theme.spacing.md }, contentContainerStyle]}>
      <View style={[styles.flex, styles.responsiveWrap, { maxWidth: theme.sizes.maxContentWidth }]}>
        {children}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.flex, { backgroundColor: theme.colors.background }, style]}>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
      />
      <OfflineBanner />
      {header}
      {keyboardAware ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  responsiveWrap: {
    width: '100%',
    alignSelf: 'center',
  },
});
