import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { MorphNodeHandle, useOptionalMorphZoom, WindowRect } from './MorphContext';

/** Shared morph ID helpers (matching finance-tracker's morph.tsx convention) */
export const ME_AVATAR = 'me-avatar';

export const meetingMorph = (
  id: string,
  part: 'icon' | 'title' | 'meta' | 'badge',
) => `meeting-${id}-${part}`;

export const pageMorph = (screen: string) => `page-${screen}`;

interface MorphProps {
  id: string;
  role?: 'source' | 'target';
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Shared element wrapper (Telegram / finance-tracker style):
 * Wraps the same piece tightly on source and destination screens under one `id`.
 * Parks hidden (`opacity: 0`) while covered or while a flyer stands in for it.
 */
export function Morph({ id, role = 'source', style, children }: MorphProps) {
  const ctx = useOptionalMorphZoom();
  const viewRef = useRef<View>(null);
  const childrenRef = useRef(children);
  childrenRef.current = children;

  const measure = useCallback(
    () =>
      new Promise<WindowRect | null>(resolve => {
        if (!viewRef.current || typeof viewRef.current.measureInWindow !== 'function') {
          resolve(null);
          return;
        }
        viewRef.current.measureInWindow((x, y, width, height) => {
          if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) {
            resolve(null);
            return;
          }
          resolve({ x, y, width, height });
        });
      }),
    [],
  );

  const handle = useMemo<MorphNodeHandle>(
    () => ({
      id,
      measure,
      renderClone: () => childrenRef.current,
    }),
    [id, measure],
  );

  useEffect(() => {
    if (!ctx || !id) return;
    ctx.registerNode(role, id, handle);
    return () => {
      ctx.unregisterNode(role, id, handle);
    };
  }, [ctx, handle, id, role]);

  const hidden =
    Boolean(ctx) &&
    (ctx!.flyingIds.has(id) || (role === 'source' && ctx!.parkedIds.has(id)));

  return (
    <View
      ref={viewRef}
      collapsable={false}
      style={[style, hidden && styles.hidden]}>
      {children}
    </View>
  );
}

/** `Morph` when `id` is provided, else renders children directly. Hugs its content. */
export function MaybeMorph({
  id,
  role = 'source',
  children,
}: {
  id?: string;
  role?: 'source' | 'target';
  children: React.ReactNode;
}) {
  if (!id) {
    return <>{children}</>;
  }
  return (
    <Morph id={id} role={role} style={styles.hug}>
      {children}
    </Morph>
  );
}

const styles = StyleSheet.create({
  hug: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  hidden: {
    opacity: 0,
  },
});
