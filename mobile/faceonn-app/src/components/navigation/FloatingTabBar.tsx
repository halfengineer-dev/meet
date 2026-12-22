import React from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus } from 'lucide-react-native';
import { useTheme } from '@/theme/useTheme';
import { useOptionalTabBarScroll } from './TabBarScrollContext';

/**
 * Dimensions mirrored from finance-tracker's `add-fab.tsx` + `FtTabBarModule`:
 * - BAR_HEIGHT = 62 (BAR_HALF = 31)
 * - GAP = 14 above the tab bar
 * - FAB_SIZE = 56, DOCKED_SCALE = 0.82
 */
const BAR_HEIGHT = 62;
const MINI_PILL_WIDTH = 56;
const MINI_PILL_HEIGHT = 54;
const GAP = 14;
const FAB_SIZE = 56;
const DOCKED_SCALE = 0.82;
const SIDE_MARGIN = 14;

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollCtx = useOptionalTabBarScroll();
  const fallbackAnim = React.useRef(new Animated.Value(0)).current;
  const progressAnim = scrollCtx?.progressAnim ?? fallbackAnim;
  const minimized = scrollCtx?.minimized ?? false;

  const rowBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 12 : 14);
  const fullBarWidth = Math.max(width - SIDE_MARGIN * 2, 260);
  const activeRoute = state.routes[state.index];
  const activeDescriptor = descriptors[activeRoute.key];

  // Expanded bar shrinks left into the mini active capsule and fades out cleanly.
  const expandedOpacity = progressAnim.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [1, 0, 0],
  });
  const expandedScaleX = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, MINI_PILL_WIDTH / fullBarWidth],
  });
  const expandedScaleY = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, MINI_PILL_HEIGHT / BAR_HEIGHT],
  });
  const expandedTranslateX = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -(fullBarWidth - MINI_PILL_WIDTH) / 2],
  });

  // Mini capsule (left) fades & scales in smoothly on scroll down.
  const miniOpacity = progressAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.45, 1],
  });
  const miniScale = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.78, 1],
  });

  // "+" FAB glides from above-bar (+GAP) down onto the minimized bar's centerline.
  const fabExpandedY = -(BAR_HEIGHT + GAP);
  const fabDockedY = -(BAR_HEIGHT - FAB_SIZE) / 2;
  const fabTranslateY = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [fabExpandedY, fabDockedY],
  });
  const fabScale = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, DOCKED_SCALE],
  });

  const surfaceBg = theme.isAmoled
    ? 'rgba(10, 10, 14, 0.96)'
    : theme.mode === 'dark'
      ? 'rgba(22, 27, 38, 0.95)'
      : 'rgba(255, 255, 255, 0.95)';
  const surfaceBorder = theme.isAmoled
    ? 'rgba(255, 255, 255, 0.16)'
    : theme.mode === 'dark'
      ? 'rgba(255, 255, 255, 0.09)'
      : 'rgba(15, 23, 42, 0.08)';

  const renderIcon = (
    routeKey: string,
    focused: boolean,
    color: string,
    size: number,
  ) => {
    const iconFn = descriptors[routeKey]?.options?.tabBarIcon;
    return iconFn ? iconFn({ focused, color, size }) : null;
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: rowBottom }]}>
      {/* Expanded floating capsule tab bar */}
      <Animated.View
        pointerEvents={minimized ? 'none' : 'auto'}
        accessibilityRole="tablist"
        style={[
          styles.expandedPill,
          {
            width: fullBarWidth,
            backgroundColor: surfaceBg,
            borderColor: surfaceBorder,
            opacity: expandedOpacity,
            transform: [
              { translateX: expandedTranslateX },
              { scaleX: expandedScaleX },
              { scaleY: expandedScaleY },
            ],
          },
          !theme.isAmoled && theme.shadows.floatingBar,
        ]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;
          const color = focused ? theme.colors.primary : theme.colors.textMuted;

          const onPress = () => {
            scrollCtx?.resetScroll();
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              testID={`floating-tab-${route.name}`}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => [
                styles.tabItem,
                focused && { backgroundColor: theme.colors.actionSoft },
                pressed && styles.pressed,
              ]}>
              {renderIcon(route.key, focused, color, 20)}
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  {
                    color,
                    fontWeight: focused ? '700' : '500',
                  },
                ]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </Animated.View>

      {/* Minimized active-tab circular capsule (bottom-left on scroll down) */}
      <Animated.View
        pointerEvents={minimized ? 'auto' : 'none'}
        style={[
          styles.miniWrap,
          {
            opacity: miniOpacity,
            transform: [{ scale: miniScale }],
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Expand tab bar"
          testID="floating-tab-expand-pill"
          onPress={() => scrollCtx?.expandTabBar()}
          style={({ pressed }) => [
            styles.miniPill,
            {
              backgroundColor: surfaceBg,
              borderColor: surfaceBorder,
            },
            !theme.isAmoled && theme.shadows.floatingBar,
            pressed && styles.pressed,
          ]}>
          {renderIcon(
            activeDescriptor.route.key,
            true,
            theme.colors.primary,
            22,
          )}
        </Pressable>
      </Animated.View>

      {/* Floating "+" New Meeting FAB (floats above bar, docks into row on scroll) */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.fabWrap,
          {
            transform: [{ translateY: fabTranslateY }, { scale: fabScale }],
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New instant meeting"
          testID="floating-tab-fab"
          onPress={() => navigation.navigate('StartInstantMeeting' as never)}
          style={({ pressed }) => [
            styles.fabBtn,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.isAmoled ? 'rgba(255,255,255,0.22)' : 'transparent',
              borderWidth: theme.isAmoled ? 1 : 0,
            },
            !theme.isAmoled && theme.shadows.clayButton,
            pressed && styles.pressed,
          ]}>
          <Plus size={25} color="#FFFFFF" strokeWidth={2.5} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: SIDE_MARGIN,
    right: SIDE_MARGIN,
    height: BAR_HEIGHT,
    justifyContent: 'center',
  },
  expandedPill: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  tabItem: {
    flex: 1,
    height: BAR_HEIGHT - 12,
    borderRadius: (BAR_HEIGHT - 12) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
  miniWrap: {
    position: 'absolute',
    left: 2,
    bottom: (BAR_HEIGHT - MINI_PILL_HEIGHT) / 2,
  },
  miniPill: {
    width: MINI_PILL_WIDTH,
    height: MINI_PILL_HEIGHT,
    borderRadius: MINI_PILL_HEIGHT / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabWrap: {
    position: 'absolute',
    right: 2,
    bottom: 0,
  },
  fabBtn: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
