import React, { useRef } from 'react';
import {
  Pressable,
  PressableProps,
  PressableStateCallbackType,
  View,
} from 'react-native';
import { useTapGuard } from '@/lib/press';
import { useOptionalMorphZoom, WindowRect } from './MorphContext';

interface ZoomLinkProps {
  onPress: () => void;
  morphIds?: string[];
  groupKey?: string;
  style?: PressableProps['style'];
  accessibilityLabel?: string;
  accessibilityRole?: PressableProps['accessibilityRole'];
  children:
    | React.ReactNode
    | ((state: PressableStateCallbackType) => React.ReactNode);
}

/**
 * Wraps a list row, card, or avatar so tapping it records its window frame
 * and triggers the iOS-style morph-zoom transition into the target screen.
 * Guards against accidental presses during drag/scroll (`TAP_SLOP = 10`).
 */
export function ZoomLink({
  onPress,
  morphIds = [],
  groupKey,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
  children,
}: ZoomLinkProps) {
  const tap = useTapGuard();
  const ctx = useOptionalMorphZoom();
  const containerRef = useRef<View>(null);

  const handlePress = (e: Parameters<typeof tap.moved>[0]) => {
    if (tap.moved(e)) {
      return;
    }

    if (!ctx || !containerRef.current || typeof containerRef.current.measureInWindow !== 'function') {
      onPress();
      return;
    }

    containerRef.current.measureInWindow((x, y, width, height) => {
      const rect: WindowRect =
        width > 0 && height > 0
          ? { x, y, width, height }
          : { x: 0, y: 0, width: 320, height: 64 };
      ctx.beginZoomOpen(rect, groupKey, morphIds);
      onPress();
    });
  };

  return (
    <View ref={containerRef} collapsable={false}>
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        onPressIn={tap.onPressIn}
        onPress={handlePress}
        style={style}>
        {children}
      </Pressable>
    </View>
  );
}
