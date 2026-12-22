import { Easing } from 'react-native';

/**
 * Copied directly from finance-tracker (`src/lib/motion.ts` + `FtMorphModule.swift`):
 * UIKit ease-in-out over 380ms so elements glide into place without bounce or overshoot.
 */
export const EASE_DURATION_MS = 380;
export const EASE_BEZIER = Easing.bezier(0.42, 0, 0.58, 1);

export const EASE = {
  duration: EASE_DURATION_MS,
  easing: EASE_BEZIER,
  useNativeDriver: true,
} as const;

/**
 * Finger-driven close drop-in duration from `FtMorphModule.swift` (`0.45`s).
 */
export const DROP_IN_DURATION_MS = 450;

/**
 * Cross-fade cutoff from `MorphFlyer` in `FtMorphModule.swift` (`progress / 0.5`):
 * swap finishes by halfway through the flight so text never doubles.
 */
export const MORPH_CROSSFADE_CUTOFF = 0.5;

/**
 * Exact cubic ease-in-out curve from `FtMorphModule.swift`:
 * `t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2`
 */
export const DROP_IN_EASING = Easing.bezier(0.65, 0, 0.35, 1);

export function cubicEaseInOut(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}
