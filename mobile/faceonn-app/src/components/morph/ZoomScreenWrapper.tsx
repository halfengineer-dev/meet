import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  DROP_IN_DURATION_MS,
  DROP_IN_EASING,
  EASE_BEZIER,
  EASE_DURATION_MS,
} from '@/lib/motion';
import { useOptionalMorphZoom } from './MorphContext';

interface ZoomScreenWrapperProps {
  morphIds?: string[];
  onClose: () => void;
  scrollOffsetRef?: React.MutableRefObject<number>;
  children: (controls: { closeWithMorph: () => void }) => React.ReactNode;
}

const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 0.65;

/**
 * Provides the iOS 18+ `morph-zoom-ios` container behavior copied from
 * finance-tracker (`FtMorphModule.swift` + `EASE` 380ms + `dropIn` 450ms):
 * - Opens by growing out of the tapped row/card's `originRect`.
 * - Swipe down (from top of scroll) or edge-swipe interactively shrinks the screen
 *   toward its originating row and collapses back into it on release.
 */
export function ZoomScreenWrapper({
  morphIds = [],
  onClose,
  scrollOffsetRef,
  children,
}: ZoomScreenWrapperProps) {
  const { width, height } = useWindowDimensions();
  const ctx = useOptionalMorphZoom();
  const openAnim = useRef(new Animated.Value(ctx?.reducedMotion ? 1 : 0)).current;
  const dragProgress = useRef(new Animated.Value(0)).current;
  const closingRef = useRef(false);
  const swipeStartedRef = useRef(false);

  const origin = ctx?.originRect ?? null;
  const targetCx = width / 2;
  const targetCy = height / 2;
  const originCx = origin ? origin.x + origin.width / 2 : targetCx;
  const originCy = origin ? origin.y + origin.height / 2 : targetCy;
  const originScale = origin
    ? Math.max(0.18, Math.min(origin.width / Math.max(width, 1), 0.92))
    : 0.92;

  useEffect(() => {
    if (!ctx) {
      openAnim.setValue(1);
      return;
    }

    if (ctx.reducedMotion) {
      openAnim.setValue(1);
      return;
    }

    openAnim.setValue(0);
    const frame = requestAnimationFrame(() => {
      ctx.startTargetFlights(morphIds);
      Animated.timing(openAnim, {
        toValue: 1,
        duration: EASE_DURATION_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }).start();
    });

    return () => {
      cancelAnimationFrame(frame);
      if (!closingRef.current) {
        ctx.forceClearMorph();
      }
    };
    // Run once on mount for the opened screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeWithMorph = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;

    if (!ctx || ctx.reducedMotion) {
      ctx?.forceClearMorph();
      onClose();
      return;
    }

    await ctx.beginZoomClose(morphIds, 0);
    ctx.finishZoomClose();

    Animated.timing(dragProgress, {
      toValue: 1,
      duration: DROP_IN_DURATION_MS,
      easing: DROP_IN_EASING,
      useNativeDriver: true,
    }).start(() => {
      onClose();
    });
  }, [ctx, dragProgress, morphIds, onClose]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (evt, gestureState) => {
          if (closingRef.current || ctx?.reducedMotion) return false;
          const atTop = (scrollOffsetRef?.current ?? 0) <= 2;
          const isEdgeSwipe = evt.nativeEvent.pageX < 36 && gestureState.dx > 12 && Math.abs(gestureState.dy) < 30;
          const isDownDrag = atTop && gestureState.dy > 12 && gestureState.dy > Math.abs(gestureState.dx) * 1.15;
          return isEdgeSwipe || isDownDrag;
        },
        onPanResponderGrant: () => {
          swipeStartedRef.current = true;
          ctx?.beginZoomClose(morphIds, 0);
        },
        onPanResponderMove: (_, gestureState) => {
          const dist = Math.max(gestureState.dy, gestureState.dx, 0);
          const p = Math.min(dist / (height * 0.45), 0.65);
          dragProgress.setValue(p);
          ctx?.setInteractiveProgress(p);
        },
        onPanResponderRelease: (_, gestureState) => {
          swipeStartedRef.current = false;
          const dist = Math.max(gestureState.dy, gestureState.dx, 0);
          const vel = Math.max(gestureState.vy, gestureState.vx, 0);
          if (dist > DISMISS_DISTANCE || vel > DISMISS_VELOCITY) {
            closingRef.current = true;
            ctx?.finishZoomClose();
            Animated.timing(dragProgress, {
              toValue: 1,
              duration: DROP_IN_DURATION_MS,
              easing: DROP_IN_EASING,
              useNativeDriver: true,
            }).start(() => {
              onClose();
            });
          } else {
            ctx?.cancelZoomClose();
            Animated.timing(dragProgress, {
              toValue: 0,
              duration: EASE_DURATION_MS,
              easing: EASE_BEZIER,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          if (!closingRef.current && swipeStartedRef.current) {
            swipeStartedRef.current = false;
            ctx?.cancelZoomClose();
            Animated.timing(dragProgress, {
              toValue: 0,
              duration: EASE_DURATION_MS,
              easing: EASE_BEZIER,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [ctx, dragProgress, height, morphIds, onClose, scrollOffsetRef],
  );

  // Combined visual progress: 0 = full screen, 1 = collapsed at originRect
  const collapseProgress = Animated.add(
    openAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 0],
    }),
    dragProgress,
  );

  const clampedCollapse = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const translateX = clampedCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, originCx - targetCx],
  });
  const translateY = clampedCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, originCy - targetCy],
  });
  const scale = clampedCollapse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, originScale],
  });
  const opacity = clampedCollapse.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 0.92, 0.15],
  });
  const borderRadius = clampedCollapse.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [0, 22, 32],
  });

  return (
    <View style={styles.backdrop} {...panResponder.panHandlers}>
      <Animated.View
        style={[
          styles.card,
          {
            opacity,
            borderRadius,
            transform: [{ translateX }, { translateY }, { scale }],
          },
        ]}>
        {children({ closeWithMorph })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  card: {
    flex: 1,
    overflow: 'hidden',
  },
});
