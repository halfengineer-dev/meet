import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { EASE_BEZIER, EASE_DURATION_MS } from '@/lib/motion';

/** Bottom padding so scroll content clears the expanded floating tab bar & FAB. */
export const FLOATING_TAB_CLEARANCE = 132;

interface TabBarScrollContextValue {
  minimized: boolean;
  progressAnim: Animated.Value;
  reportScrollY: (y: number) => void;
  handleScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  expandTabBar: () => void;
  resetScroll: () => void;
}

const TabBarScrollContext = createContext<TabBarScrollContextValue | null>(null);

export function TabBarScrollProvider({ children }: { children: React.ReactNode }) {
  const [minimized, setMinimized] = useState(false);
  const minimizedRef = useRef(false);
  const lastYRef = useRef(0);
  const progressAnim = useRef(new Animated.Value(0)).current;

  const animateTo = useCallback(
    (nextMinimized: boolean) => {
      if (minimizedRef.current === nextMinimized) {
        return;
      }
      minimizedRef.current = nextMinimized;
      setMinimized(nextMinimized);
      Animated.timing(progressAnim, {
        toValue: nextMinimized ? 1 : 0,
        duration: EASE_DURATION_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }).start();
    },
    [progressAnim],
  );

  const reportScrollY = useCallback(
    (y: number) => {
      if (y <= 12) {
        lastYRef.current = Math.max(y, 0);
        animateTo(false);
        return;
      }

      const dy = y - lastYRef.current;
      if (Math.abs(dy) < 5) {
        return;
      }

      lastYRef.current = y;
      if (dy > 6 && y > 28) {
        animateTo(true);
      } else if (dy < -6) {
        animateTo(false);
      }
    },
    [animateTo],
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      reportScrollY(event.nativeEvent.contentOffset.y);
    },
    [reportScrollY],
  );

  const expandTabBar = useCallback(() => {
    animateTo(false);
  }, [animateTo]);

  const resetScroll = useCallback(() => {
    lastYRef.current = 0;
    animateTo(false);
  }, [animateTo]);

  const value = useMemo<TabBarScrollContextValue>(
    () => ({
      minimized,
      progressAnim,
      reportScrollY,
      handleScroll,
      expandTabBar,
      resetScroll,
    }),
    [minimized, progressAnim, reportScrollY, handleScroll, expandTabBar, resetScroll],
  );

  return (
    <TabBarScrollContext.Provider value={value}>{children}</TabBarScrollContext.Provider>
  );
}

export function useOptionalTabBarScroll(): TabBarScrollContextValue | null {
  return useContext(TabBarScrollContext);
}
