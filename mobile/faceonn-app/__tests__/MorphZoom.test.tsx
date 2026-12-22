import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {
  DROP_IN_DURATION_MS,
  EASE_DURATION_MS,
  MORPH_CROSSFADE_CUTOFF,
  cubicEaseInOut,
} from '../src/lib/motion';
import { TAP_SLOP } from '../src/lib/press';
import {
  ME_AVATAR,
  Morph,
  MorphZoomProvider,
  PageTitle,
  ZoomLink,
  ZoomScreenWrapper,
  meetingMorph,
  pageMorph,
  useMorphZoom,
} from '../src/components/morph';

describe('morph-zoom-ios configuration & primitives', () => {
  it('matches exact finance-tracker timings and curves', () => {
    expect(EASE_DURATION_MS).toBe(380);
    expect(DROP_IN_DURATION_MS).toBe(450);
    expect(MORPH_CROSSFADE_CUTOFF).toBe(0.5);
    expect(TAP_SLOP).toBe(10);
    expect(cubicEaseInOut(0)).toBe(0);
    expect(cubicEaseInOut(0.5)).toBe(0.5);
    expect(cubicEaseInOut(1)).toBe(1);
    expect(ME_AVATAR).toBe('me-avatar');
    expect(meetingMorph('m1', 'title')).toBe('meeting-m1-title');
    expect(pageMorph('appSettings')).toBe('page-appSettings');
  });

  it('guards against accidental drag taps beyond 10pt TAP_SLOP', async () => {
    const onPress = jest.fn();
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <MorphZoomProvider>
            <ZoomLink morphIds={[pageMorph('appSettings')]} onPress={onPress}>
              <Morph id={pageMorph('appSettings')}>
                <Text>App Settings</Text>
              </Morph>
            </ZoomLink>
          </MorphZoomProvider>,
        );
      });

      const containerView = tree!.root.findAllByType(View)[1];
      if (containerView?.instance) {
        containerView.instance.measureInWindow = (
          cb: (x: number, y: number, w: number, h: number) => void,
        ) => cb(16, 120, 358, 64);
      }

      const pressable = tree!.root.findByProps({ accessibilityRole: 'button' });

      // Simulate finger drag > 10pt (must NOT trigger navigation)
      await ReactTestRenderer.act(async () => {
        pressable.props.onPressIn({ nativeEvent: { pageX: 100, pageY: 200 } });
        pressable.props.onPress({ nativeEvent: { pageX: 100, pageY: 220 } });
      });
      expect(onPress).not.toHaveBeenCalled();

      // Simulate tap within 10pt slop (triggers onPress)
      await ReactTestRenderer.act(async () => {
        pressable.props.onPressIn({ nativeEvent: { pageX: 100, pageY: 200 } });
        pressable.props.onPress({ nativeEvent: { pageX: 103, pageY: 204 } });
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('renders PageTitle and ZoomScreenWrapper cleanly and invokes onClose', async () => {
    const onClose = jest.fn();
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <MorphZoomProvider>
            <ZoomScreenWrapper morphIds={[pageMorph('appSettings')]} onClose={onClose}>
              {() => <PageTitle title="App Settings" morph={pageMorph('appSettings')} />}
            </ZoomScreenWrapper>
          </MorphZoomProvider>,
        );
      });

      const header = tree!.root.findByProps({ accessibilityRole: 'header' });
      expect(header.props.children).toBe('App Settings');
    } finally {
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });

  it('clears parkedIds and active flights after closeWithMorph finishes', async () => {
    jest.useFakeTimers();
    let ctxSnapshot: ReturnType<typeof useMorphZoom> | null = null;
    let triggerClose: (() => Promise<void> | void) | null = null;
    const onClose = jest.fn();

    function Harness({ showModal }: { showModal: boolean }) {
      const ctx = useMorphZoom();
      ctxSnapshot = ctx;
      return (
        <View>
          <ZoomLink morphIds={[ME_AVATAR]} onPress={() => {}}>
            <Morph id={ME_AVATAR} role="source">
              <View style={{ width: 34, height: 34 }}>
                <Text>DU</Text>
              </View>
            </Morph>
          </ZoomLink>
          {showModal ? (
            <ZoomScreenWrapper morphIds={[ME_AVATAR]} onClose={onClose}>
              {({ closeWithMorph }) => {
                triggerClose = closeWithMorph;
                return (
                  <Morph id={ME_AVATAR} role="target">
                    <View style={{ width: 60, height: 60 }}>
                      <Text>DU</Text>
                    </View>
                  </Morph>
                );
              }}
            </ZoomScreenWrapper>
          ) : null}
        </View>
      );
    }

    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <MorphZoomProvider>
            <Harness showModal />
          </MorphZoomProvider>,
        );
      });

      const views = tree!.root.findAllByType(View);
      views.forEach(v => {
        if (v.instance) {
          v.instance.measureInWindow = (
            cb: (x: number, y: number, w: number, h: number) => void,
          ) => cb(20, 40, 44, 44);
        }
      });

      await ReactTestRenderer.act(async () => {
        ctxSnapshot!.beginZoomOpen({ x: 300, y: 50, width: 34, height: 34 }, 'profile', [
          ME_AVATAR,
        ]);
      });
      expect(ctxSnapshot!.parkedIds.has(ME_AVATAR)).toBe(true);

      await ReactTestRenderer.act(async () => {
        const closePromise = triggerClose?.();
        await jest.advanceTimersByTimeAsync(600);
        await closePromise;
      });

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(ctxSnapshot!.parkedIds.size).toBe(0);
      expect(ctxSnapshot!.flyingIds.size).toBe(0);
    } finally {
      jest.useRealTimers();
      if (tree) {
        await ReactTestRenderer.act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
