import React, { useRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useTheme } from '@/theme/useTheme';
import { PageTitle, ZoomScreenWrapper } from '@/components/morph';

interface ZoomedSubScreenProps {
  title: string;
  titleMorph?: string;
  extraMorphIds?: string[];
  onBack: () => void;
  keyboardAware?: boolean;
  rightElement?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared container for morph-zoomed screens (Profile, Settings subpages):
 * Minimal back button at top (no nav-bar title so it never cross-fades),
 * 34pt `PageTitle` inside the scroll view where the row's title lands,
 * and interactive swipe-down / edge-swipe collapse back to the originating row.
 */
export function ZoomedSubScreen({
  title,
  titleMorph,
  extraMorphIds = [],
  onBack,
  keyboardAware = false,
  rightElement,
  children,
}: ZoomedSubScreenProps) {
  const theme = useTheme();
  const scrollOffsetRef = useRef(0);
  const morphIds = titleMorph ? [titleMorph, ...extraMorphIds] : extraMorphIds;

  return (
    <ZoomScreenWrapper
      morphIds={morphIds}
      onClose={onBack}
      scrollOffsetRef={scrollOffsetRef}>
      {({ closeWithMorph }) => {
        const body = (
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={e => {
              scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
            }}
            contentContainerStyle={[
              styles.content,
              { maxWidth: theme.sizes.maxContentWidth },
            ]}>
            <PageTitle title={title} morph={titleMorph} />
            {children}
          </ScrollView>
        );

        return (
          <SafeAreaView
            edges={['top', 'left', 'right']}
            style={[styles.root, { backgroundColor: theme.colors.background }]}>
            <StatusBar
              barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
              backgroundColor={theme.colors.background}
            />
            <View style={styles.topBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={closeWithMorph}
                style={({ pressed }) => [
                  styles.backBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                  pressed && styles.backPressed,
                ]}>
                <ArrowLeft size={20} color={theme.colors.textPrimary} />
              </Pressable>
              {rightElement ? <View>{rightElement}</View> : null}
            </View>
            {keyboardAware ? (
              <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                {body}
              </KeyboardAvoidingView>
            ) : (
              body
            )}
          </SafeAreaView>
        );
      }}
    </ZoomScreenWrapper>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: {
    opacity: 0.7,
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
    gap: 12,
  },
});
