import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  DROP_IN_DURATION_MS,
  DROP_IN_EASING,
  EASE_BEZIER,
  EASE_DURATION_MS,
  MORPH_CROSSFADE_CUTOFF,
} from '@/lib/motion';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MorphNodeHandle {
  id: string;
  measure: () => Promise<WindowRect | null>;
  renderClone: () => React.ReactNode;
}

interface ActiveFlight {
  id: string;
  from: WindowRect;
  to: WindowRect;
  fromNode: React.ReactNode;
  toNode: React.ReactNode;
  /** True on closing (swipe/back): cross-fades toNode -> fromNode */
  reverse: boolean;
}

interface MorphZoomContextValue {
  reducedMotion: boolean;
  originRect: WindowRect | null;
  activeGroupKey: string | null;
  parkedIds: ReadonlySet<string>;
  flyingIds: ReadonlySet<string>;
  progressAnim: Animated.Value;
  registerNode: (role: 'source' | 'target', id: string, handle: MorphNodeHandle) => void;
  unregisterNode: (role: 'source' | 'target', id: string, handle: MorphNodeHandle) => void;
  beginZoomOpen: (origin: WindowRect, groupKey?: string, morphIds?: string[]) => void;
  startTargetFlights: (morphIds?: string[]) => void;
  beginZoomClose: (morphIds?: string[], interactiveProgress?: number) => void;
  finishZoomClose: () => void;
  cancelZoomClose: () => void;
  setInteractiveProgress: (progress: number) => void;
}

const MorphZoomContext = createContext<MorphZoomContextValue | null>(null);

export function useMorphZoom(): MorphZoomContextValue {
  const ctx = useContext(MorphZoomContext);
  if (!ctx) {
    throw new Error('useMorphZoom must be used within MorphZoomProvider');
  }
  return ctx;
}

export function useOptionalMorphZoom(): MorphZoomContextValue | null {
  return useContext(MorphZoomContext);
}

export function MorphZoomProvider({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [originRect, setOriginRect] = useState<WindowRect | null>(null);
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [parkedIds, setParkedIds] = useState<Set<string>>(() => new Set());
  const [flights, setFlights] = useState<ActiveFlight[]>([]);

  const progressAnim = useRef(new Animated.Value(1)).current;
  const sourcesRef = useRef<Map<string, MorphNodeHandle[]>>(new Map());
  const targetsRef = useRef<Map<string, MorphNodeHandle[]>>(new Map());
  const activeMorphIdsRef = useRef<string[]>([]);
  const watchdogRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) {
          setReducedMotion(enabled);
        }
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
      setReducedMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  // Watchdog (~10Hz while parked, matching FtMorphModule.swift armWatchdog)
  useEffect(() => {
    if (parkedIds.size === 0) {
      if (watchdogRef.current) {
        clearInterval(watchdogRef.current);
        watchdogRef.current = null;
      }
      return;
    }

    watchdogRef.current = setInterval(() => {
      const stillHasTarget = Array.from(parkedIds).some(id => {
        const t = targetsRef.current.get(id);
        return Boolean(t && t.length > 0);
      });
      if (!stillHasTarget && flights.length === 0) {
        setParkedIds(new Set());
        setOriginRect(null);
        setActiveGroupKey(null);
      }
    }, 100);

    return () => {
      if (watchdogRef.current) {
        clearInterval(watchdogRef.current);
        watchdogRef.current = null;
      }
    };
  }, [flights.length, parkedIds]);

  const registerNode = useCallback(
    (role: 'source' | 'target', id: string, handle: MorphNodeHandle) => {
      const map = role === 'source' ? sourcesRef.current : targetsRef.current;
      const list = map.get(id) ?? [];
      if (!list.includes(handle)) {
        map.set(id, [...list, handle]);
      }
    },
    [],
  );

  const unregisterNode = useCallback(
    (role: 'source' | 'target', id: string, handle: MorphNodeHandle) => {
      const map = role === 'source' ? sourcesRef.current : targetsRef.current;
      const list = map.get(id);
      if (!list) return;
      const next = list.filter(item => item !== handle);
      if (next.length === 0) {
        map.delete(id);
      } else {
        map.set(id, next);
      }
    },
    [],
  );

  const beginZoomOpen = useCallback(
    (origin: WindowRect, groupKey?: string, morphIds: string[] = []) => {
      setOriginRect(origin);
      setActiveGroupKey(groupKey ?? null);
      activeMorphIdsRef.current = morphIds;
      if (!reducedMotion && morphIds.length > 0) {
        setParkedIds(new Set(morphIds));
      }
    },
    [reducedMotion],
  );

  const startTargetFlights = useCallback(
    async (explicitIds?: string[]) => {
      if (reducedMotion) {
        setFlights([]);
        return;
      }
      const ids = explicitIds && explicitIds.length > 0 ? explicitIds : activeMorphIdsRef.current;
      if (ids.length === 0) {
        return;
      }

      const resolved: ActiveFlight[] = [];
      for (const id of ids) {
        const srcList = sourcesRef.current.get(id);
        const dstList = targetsRef.current.get(id);
        const src = srcList?.[srcList.length - 1];
        const dst = dstList?.[dstList.length - 1];
        if (!src || !dst) continue;
        const [from, to] = await Promise.all([src.measure(), dst.measure()]);
        if (
          !from ||
          !to ||
          from.width <= 0 ||
          from.height <= 0 ||
          to.width <= 0 ||
          to.height <= 0
        ) {
          continue;
        }
        resolved.push({
          id,
          from,
          to,
          fromNode: src.renderClone(),
          toNode: dst.renderClone(),
          reverse: false,
        });
      }

      if (resolved.length === 0) {
        return;
      }

      progressAnim.setValue(0);
      setFlights(resolved);
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: EASE_DURATION_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setFlights([]);
        }
      });
    },
    [progressAnim, reducedMotion],
  );

  const beginZoomClose = useCallback(
    async (explicitIds?: string[], interactiveProgress = 0) => {
      if (reducedMotion) {
        return;
      }
      const ids = explicitIds && explicitIds.length > 0 ? explicitIds : activeMorphIdsRef.current;
      if (ids.length === 0) {
        return;
      }

      const resolved: ActiveFlight[] = [];
      for (const id of ids) {
        const srcList = sourcesRef.current.get(id);
        const dstList = targetsRef.current.get(id);
        const src = srcList?.[srcList.length - 1];
        const dst = dstList?.[dstList.length - 1];
        if (!src || !dst) continue;
        const [to, from] = await Promise.all([src.measure(), dst.measure()]);
        if (!from || !to || from.width <= 0 || to.width <= 0) continue;
        resolved.push({
          id,
          from,
          to,
          fromNode: dst.renderClone(),
          toNode: src.renderClone(),
          reverse: true,
        });
      }

      if (resolved.length > 0) {
        progressAnim.setValue(interactiveProgress);
        setFlights(resolved);
      }
    },
    [progressAnim, reducedMotion],
  );

  const setInteractiveProgress = useCallback(
    (progress: number) => {
      progressAnim.setValue(Math.min(Math.max(progress, 0), 1));
    },
    [progressAnim],
  );

  const finishZoomClose = useCallback(() => {
    if (reducedMotion) {
      setFlights([]);
      setParkedIds(new Set());
      setOriginRect(null);
      setActiveGroupKey(null);
      return;
    }

    Animated.timing(progressAnim, {
      toValue: 1,
      duration: DROP_IN_DURATION_MS,
      easing: DROP_IN_EASING,
      useNativeDriver: true,
    }).start(() => {
      setFlights([]);
      setParkedIds(new Set());
      setOriginRect(null);
      setActiveGroupKey(null);
    });
  }, [progressAnim, reducedMotion]);

  const cancelZoomClose = useCallback(() => {
    Animated.timing(progressAnim, {
      toValue: 0,
      duration: EASE_DURATION_MS,
      easing: EASE_BEZIER,
      useNativeDriver: true,
    }).start(() => {
      setFlights([]);
    });
  }, [progressAnim]);

  const flyingIds = useMemo(() => new Set(flights.map(f => f.id)), [flights]);

  const value = useMemo<MorphZoomContextValue>(
    () => ({
      reducedMotion,
      originRect,
      activeGroupKey,
      parkedIds,
      flyingIds,
      progressAnim,
      registerNode,
      unregisterNode,
      beginZoomOpen,
      startTargetFlights,
      beginZoomClose,
      finishZoomClose,
      cancelZoomClose,
      setInteractiveProgress,
    }),
    [
      reducedMotion,
      originRect,
      activeGroupKey,
      parkedIds,
      flyingIds,
      progressAnim,
      registerNode,
      unregisterNode,
      beginZoomOpen,
      startTargetFlights,
      beginZoomClose,
      finishZoomClose,
      cancelZoomClose,
      setInteractiveProgress,
    ],
  );

  return (
    <MorphZoomContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {flights.length > 0 ? (
          <View
            pointerEvents="none"
            style={[styles.overlay, { width, height }]}>
            {flights.map(flight => (
              <MorphFlyerView
                key={`${flight.id}-${flight.reverse ? 'rev' : 'fwd'}`}
                flight={flight}
                progress={progressAnim}
              />
            ))}
          </View>
        ) : null}
      </View>
    </MorphZoomContext.Provider>
  );
}

/**
 * Matches `MorphFlyer` in `FtMorphModule.swift`:
 * Cross-fade completes by 50% progress (`progress / 0.5`) so text never doubles,
 * and scale interpolates smoothly from source box to destination box.
 */
function MorphFlyerView({
  flight,
  progress,
}: {
  flight: ActiveFlight;
  progress: Animated.Value;
}) {
  const { from, to, fromNode, toNode } = flight;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const scaleX = to.width / Math.max(from.width, 1);
  const scaleY = to.height / Math.max(from.height, 1);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dx + (to.width - from.width) * 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dy],
  });
  const animScaleX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, scaleX],
  });
  const animScaleY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, scaleY],
  });

  // Cross-fade finished by 50% progress (`MORPH_CROSSFADE_CUTOFF = 0.5`)
  const fromOpacity = progress.interpolate({
    inputRange: [0, MORPH_CROSSFADE_CUTOFF, 1],
    outputRange: [1, 0, 0],
  });
  const toOpacity = progress.interpolate({
    inputRange: [0, MORPH_CROSSFADE_CUTOFF, 1],
    outputRange: [0, 1, 1],
  });

  return (
    <Animated.View
      style={[
        styles.flyerBox,
        {
          left: from.x,
          top: from.y,
          width: from.width,
          height: from.height,
          transform: [
            { translateX },
            { translateY },
            { scaleX: animScaleX },
            { scaleY: animScaleY },
          ],
        },
      ]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fromOpacity }]}>
        {fromNode}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: toOpacity }]}>
        {toNode}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
  },
  flyerBox: {
    position: 'absolute',
    overflow: 'visible',
  },
});
