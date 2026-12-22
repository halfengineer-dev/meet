import { useRef } from 'react';
import { Platform, ViewStyle } from 'react-native';

/**
 * Copied from finance-tracker (`src/lib/press.ts`):
 * How far (pt) a finger may wander and still count as a tap.
 * Prevents drag-down / swipe-back gestures from accidentally triggering row presses.
 */
export const TAP_SLOP = 10;

type PressEvent = {
  nativeEvent: { pageX: number; pageY: number };
  preventDefault?: () => void;
};

export function pressedStyle(pressed: boolean, opacity = 0.6): ViewStyle | null {
  return pressed && Platform.OS !== 'android' ? { opacity } : null;
}

export function useTapGuard() {
  const down = useRef({ x: 0, y: 0 });
  return {
    onPressIn: (e: PressEvent) => {
      down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    moved: (e: PressEvent) =>
      Math.abs(e.nativeEvent.pageX - down.current.x) > TAP_SLOP ||
      Math.abs(e.nativeEvent.pageY - down.current.y) > TAP_SLOP,
  };
}
