import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Settings } from 'lucide-react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import {
  DROP_IN_DURATION_MS,
  DROP_IN_EASING,
  EASE_BEZIER,
  EASE_DURATION_MS,
} from '@/lib/motion';
import { pressedStyle } from '@/lib/press';
import { pageMorph, ZoomLink } from '@/components/morph';
import {
  JoinMeetingForm,
  SignInForm,
  SignUpForm,
} from './AuthSheetForms';

const LAUNCH_BG = require('@/assets/images/launch-screen-bg.png');
const FACEONN_MARK = require('@/assets/images/faceonn-mark.png');
const FACEONN_WORDMARK = require('@/assets/images/faceonn-wordmark.png');

const LOGO_TRAVEL_MS = 560;
const STAGGER_ITEM_MS = 240;
const STAGGER_GAP_MS = 55;
const COLLAPSE_DISTANCE = 90;
const COLLAPSE_VELOCITY = 0.65;

// Exact normalized bounds of mark & wordmark inside launch-screen-logo.png (1024x1024)
const MARK_W_RATIO = 573 / 1024;
const MARK_H_RATIO = 352 / 1024;
const MARK_CX_RATIO = (222 + 573 / 2) / 1024;
const MARK_CY_RATIO = (140 + 352 / 2) / 1024;

const WORD_W_RATIO = 880 / 1024;
const WORD_H_RATIO = 299 / 1024;
const WORD_CX_RATIO = (72 + 880 / 2) / 1024;
const WORD_CY_RATIO = (585 + 299 / 2) / 1024;

export type WelcomeSheetMode = 'welcome' | 'signin' | 'signup' | 'join';

interface WelcomeExperienceProps {
  /** 'animated' starts at Launch Screen center and flies the logo into Welcome; 'settled' renders Welcome immediately. */
  mode: 'animated' | 'settled';
  /** For 'animated' mode: becomes true once app initialization / session check finishes (or offline). */
  readyToReveal?: boolean;
  initialSheetMode?: WelcomeSheetMode;
  onAuthenticated: () => void;
  onWaitingRoom: (params: { roomId: string; passcode?: string }) => void;
  onForgotPassword: (email: string) => void;
  onOpenSettings: () => void;
}

export function WelcomeExperience({
  mode,
  readyToReveal = true,
  initialSheetMode = 'welcome',
  onAuthenticated,
  onWaitingRoom,
  onForgotPassword,
  onOpenSettings,
}: WelcomeExperienceProps) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [reducedMotion, setReducedMotion] = useState(false);
  const [heroCenterY, setHeroCenterY] = useState<number | null>(null);
  const [sheetMode, setSheetMode] = useState<WelcomeSheetMode>(initialSheetMode);
  const [collapsedHeight, setCollapsedHeight] = useState(
    332 + Math.max(insets.bottom, 20),
  );

  const hasAnimatedRef = useRef(false);
  const rootRef = useRef<View>(null);
  const heroSlotRef = useRef<View>(null);
  const scrollOffsetRef = useRef(0);
  const isExpandedRef = useRef(initialSheetMode !== 'welcome');

  // Proportional responsive sizing across small/large phones and tablets
  const launchLogoSize = Math.min(width * 0.56, 250);
  const heroLogoSize = Math.min(width * 0.43, 192);
  const destScale = heroLogoSize / launchLogoSize;
  const launchCenterY = height / 2;

  const expandedTopGap = Math.max(insets.top + 54, 96);
  const expandedSheetHeight = Math.max(height - expandedTopGap, collapsedHeight + 160);
  const travelDistance = Math.max(expandedSheetHeight - collapsedHeight, 120);

  const isSettled = mode === 'settled';
  const moveAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const bgTransformAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const subtitleAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const panelAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const headingAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const subheadingAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const signInAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const signUpAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;
  const joinAnim = useRef(new Animated.Value(isSettled ? 1 : 0)).current;

  // 0 = collapsed Welcome sheet, 1 = expanded SignIn / SignUp / Join sheet
  const expandAnim = useRef(
    new Animated.Value(initialSheetMode === 'welcome' ? 0 : 1),
  ).current;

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

  const expandSheet = useCallback(
    (nextMode: Exclude<WelcomeSheetMode, 'welcome'>) => {
      scrollOffsetRef.current = 0;
      setSheetMode(nextMode);
      isExpandedRef.current = true;
      Animated.timing(expandAnim, {
        toValue: 1,
        duration: reducedMotion ? 180 : EASE_DURATION_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }).start();
    },
    [expandAnim, reducedMotion],
  );

  const collapseSheet = useCallback(() => {
    if (!isExpandedRef.current) return;
    isExpandedRef.current = false;
    Animated.timing(expandAnim, {
      toValue: 0,
      duration: reducedMotion ? 180 : DROP_IN_DURATION_MS,
      easing: DROP_IN_EASING,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !isExpandedRef.current) {
        setSheetMode('welcome');
      }
    });
  }, [expandAnim, reducedMotion]);

  // Android hardware back collapses expanded sheet before leaving screen
  useEffect(() => {
    if (sheetMode === 'welcome') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      collapseSheet();
      return true;
    });
    return () => sub.remove();
  }, [collapseSheet, sheetMode]);

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gestureState) => {
          if (!isExpandedRef.current) return false;
          const atTop = scrollOffsetRef.current <= 2;
          return (
            atTop &&
            gestureState.dy > 10 &&
            gestureState.dy > Math.abs(gestureState.dx) * 1.15
          );
        },
        onPanResponderMove: (_evt, gestureState) => {
          const dy = Math.max(gestureState.dy, 0);
          const p = Math.max(0, Math.min(1, 1 - dy / travelDistance));
          expandAnim.setValue(p);
        },
        onPanResponderRelease: (_evt, gestureState) => {
          if (
            gestureState.dy > COLLAPSE_DISTANCE ||
            gestureState.vy > COLLAPSE_VELOCITY
          ) {
            collapseSheet();
          } else {
            Animated.timing(expandAnim, {
              toValue: 1,
              duration: EASE_DURATION_MS,
              easing: EASE_BEZIER,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          if (isExpandedRef.current) {
            Animated.timing(expandAnim, {
              toValue: 1,
              duration: EASE_DURATION_MS,
              easing: EASE_BEZIER,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [collapseSheet, expandAnim, travelDistance],
  );

  const measureHeroSlot = useCallback(() => {
    if (!heroSlotRef.current || !rootRef.current) return;
    if (
      typeof heroSlotRef.current.measureInWindow !== 'function' ||
      typeof rootRef.current.measureInWindow !== 'function'
    ) {
      setHeroCenterY(Math.round(height * 0.31));
      return;
    }

    rootRef.current.measureInWindow((_rx, ry) => {
      heroSlotRef.current?.measureInWindow((_hx, hy, _hw, hh) => {
        if (hh > 0 && Number.isFinite(hy)) {
          setHeroCenterY(hy - ry + hh / 2);
        }
      });
    });
  }, [height]);

  useEffect(() => {
    if (isSettled) {
      return;
    }
    if (!readyToReveal || heroCenterY === null || hasAnimatedRef.current) {
      return;
    }
    hasAnimatedRef.current = true;

    if (reducedMotion) {
      moveAnim.setValue(1);
      Animated.parallel([
        Animated.timing(bgTransformAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(subtitleAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(panelAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(headingAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(subheadingAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(signInAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(signUpAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
        Animated.timing(joinAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
      ]).start();
      return;
    }

    const makeItemAnim = (anim: Animated.Value) =>
      Animated.timing(anim, {
        toValue: 1,
        duration: STAGGER_ITEM_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      });

    Animated.parallel([
      Animated.timing(moveAnim, {
        toValue: 1,
        duration: LOGO_TRAVEL_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }),
      Animated.timing(bgTransformAnim, {
        toValue: 1,
        duration: LOGO_TRAVEL_MS,
        easing: EASE_BEZIER,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(Math.round(LOGO_TRAVEL_MS * 0.56)),
        Animated.parallel([
          Animated.timing(subtitleAnim, {
            toValue: 1,
            duration: 260,
            easing: EASE_BEZIER,
            useNativeDriver: true,
          }),
          Animated.timing(panelAnim, {
            toValue: 1,
            duration: 340,
            easing: EASE_BEZIER,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(Math.round(LOGO_TRAVEL_MS * 0.72)),
        Animated.stagger(STAGGER_GAP_MS, [
          makeItemAnim(headingAnim),
          makeItemAnim(subheadingAnim),
          makeItemAnim(signInAnim),
          makeItemAnim(signUpAnim),
          makeItemAnim(joinAnim),
        ]),
      ]),
    ]).start();
  }, [
    bgTransformAnim,
    headingAnim,
    heroCenterY,
    isSettled,
    joinAnim,
    moveAnim,
    panelAnim,
    readyToReveal,
    reducedMotion,
    signInAnim,
    signUpAnim,
    subheadingAnim,
    subtitleAnim,
  ]);

  // --- Shared-element geometry for Camera Mark & "Faceonn" Wordmark ---
  const targetCenterY = heroCenterY ?? Math.round(height * 0.31);
  const topHeaderCy = insets.top + 26;

  // 1. Camera Mark
  const baseMarkW = launchLogoSize * MARK_W_RATIO;
  const baseMarkH = launchLogoSize * MARK_H_RATIO;
  const baseMarkCx = width / 2 + (MARK_CX_RATIO - 0.5) * launchLogoSize;
  const baseMarkCy = launchCenterY + (MARK_CY_RATIO - 0.5) * launchLogoSize;

  const heroMarkCx = width / 2 + (MARK_CX_RATIO - 0.5) * heroLogoSize;
  const heroMarkCy = targetCenterY + (MARK_CY_RATIO - 0.5) * heroLogoSize;

  const topMarkW = 32;
  const topMarkScale = topMarkW / baseMarkW;
  const topMarkCx = 20 + topMarkW / 2;
  const topMarkCy = topHeaderCy;

  const markTranslateX = Animated.add(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, heroMarkCx - baseMarkCx],
    }),
    expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, topMarkCx - heroMarkCx],
    }),
  );

  const markTranslateY = Animated.add(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, heroMarkCy - baseMarkCy],
    }),
    expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, topMarkCy - heroMarkCy],
    }),
  );

  const markScale = Animated.multiply(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, destScale],
    }),
    expandAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, topMarkScale / destScale],
    }),
  );

  // 2. "Faceonn" Wordmark (arrives and settles next to the camera mark in top-left corner)
  const baseWordW = launchLogoSize * WORD_W_RATIO;
  const baseWordH = launchLogoSize * WORD_H_RATIO;
  const baseWordCx = width / 2 + (WORD_CX_RATIO - 0.5) * launchLogoSize;
  const baseWordCy = launchCenterY + (WORD_CY_RATIO - 0.5) * launchLogoSize;

  const heroWordCx = width / 2 + (WORD_CX_RATIO - 0.5) * heroLogoSize;
  const heroWordCy = targetCenterY + (WORD_CY_RATIO - 0.5) * heroLogoSize;

  const topWordW = 78;
  const topWordScale = topWordW / baseWordW;
  const topWordCx = 20 + topMarkW + 8 + topWordW / 2;
  const topWordCy = topHeaderCy;

  const wordTranslateX = Animated.add(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, heroWordCx - baseWordCx],
    }),
    expandAnim.interpolate({
      inputRange: [0, 0.14, 0.86, 1],
      outputRange: [0, 0, topWordCx - heroWordCx + 14, topWordCx - heroWordCx],
    }),
  );

  const wordTranslateY = Animated.add(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, heroWordCy - baseWordCy],
    }),
    expandAnim.interpolate({
      inputRange: [0, 0.1, 1],
      outputRange: [0, (topWordCy - heroWordCy) * 0.08, topWordCy - heroWordCy],
    }),
  );

  const wordScale = Animated.multiply(
    moveAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, destScale],
    }),
    expandAnim.interpolate({
      inputRange: [0, 0.1, 1],
      outputRange: [1, 1, topWordScale / destScale],
    }),
  );

  const panelRevealTranslateY = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [44, 0],
  });

  const sheetExpandTranslateY = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [travelDistance, 0],
  });

  const combinedSheetTranslateY = Animated.add(
    panelRevealTranslateY,
    sheetExpandTranslateY,
  );

  const welcomeContentOpacity = expandAnim.interpolate({
    inputRange: [0, 0.35],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const expandedContentOpacity = expandAnim.interpolate({
    inputRange: [0.25, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const settingsOpacity = Animated.multiply(
    bgTransformAnim,
    expandAnim.interpolate({
      inputRange: [0, 0.3],
      outputRange: [1, 0],
      extrapolate: 'clamp',
    }),
  );

  const heroSubtitleOpacity = Animated.multiply(
    subtitleAnim,
    expandAnim.interpolate({
      inputRange: [0, 0.3],
      outputRange: [1, 0],
      extrapolate: 'clamp',
    }),
  );

  const staggerStyle = (anim: Animated.Value) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [14, 0],
        }),
      },
    ],
  });

  const isDark = theme.mode === 'dark';
  const heroBgColor = theme.isAmoled
    ? '#000000'
    : isDark
      ? '#0B111E'
      : '#F2F6FC';

  const panelSurface = theme.isAmoled
    ? '#05070B'
    : isDark
      ? '#121826'
      : 'rgba(255, 255, 255, 0.96)';
  const panelBorder = theme.isAmoled
    ? '#1B2434'
    : isDark
      ? 'rgba(51, 65, 85, 0.72)'
      : 'rgba(226, 232, 240, 0.95)';

  const signUpBg = theme.isAmoled
    ? '#0A0E16'
    : isDark
      ? '#172238'
      : '#F7FAFF';
  const signUpBorder = theme.isAmoled
    ? '#1B2434'
    : isDark
      ? '#26344E'
      : '#E2E9F5';

  const joinBg = theme.isAmoled
    ? '#090F1A'
    : isDark
      ? '#132038'
      : '#EAF1FD';
  const joinBorder = theme.isAmoled
    ? '#1A253A'
    : isDark
      ? '#223354'
      : '#DCE7F9';

  const headingColor = isDark ? theme.colors.textPrimary : '#0C1B44';

  const expandedTitle =
    sheetMode === 'signin'
      ? t('welcome.signIn')
      : sheetMode === 'signup'
        ? t('welcome.createAccount')
        : t('meetings.joinTitle');

  return (
    <View
      ref={rootRef}
      onLayout={measureHeroSlot}
      style={[styles.root, { backgroundColor: heroBgColor }]}>
      <StatusBar
        barStyle={isDark && isSettled ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />

      {/* Base Launch Background */}
      <Animated.Image
        source={LAUNCH_BG}
        style={[
          styles.fullBg,
          {
            opacity: isDark
              ? bgTransformAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, theme.isAmoled ? 0.08 : 0.14],
                })
              : 1,
          },
        ]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />

      {/* Soft Brand Gradient Overlay */}
      <Animated.View
        pointerEvents="none"
        style={[styles.fullBg, { opacity: bgTransformAnim }]}>
        <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="welcomeHeroGlow" cx="50%" cy="32%" r="65%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#1D5CE5' : '#FFFFFF'}
                stopOpacity={isDark ? (theme.isAmoled ? '0.18' : '0.26') : '0.28'}
              />
              <Stop
                offset="55%"
                stopColor="#1D5CE5"
                stopOpacity={isDark ? '0.08' : '0.07'}
              />
              <Stop
                offset="100%"
                stopColor={isDark ? heroBgColor : '#DBEAFE'}
                stopOpacity={isDark ? '0.92' : '0.18'}
              />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#welcomeHeroGlow)" />
        </Svg>
      </Animated.View>

      {/* Upper Hero Layout */}
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <Animated.View
          pointerEvents={sheetMode === 'welcome' ? 'auto' : 'none'}
          style={[styles.topBar, { opacity: settingsOpacity }]}>
          <ZoomLink
            morphIds={[pageMorph('appSettings')]}
            accessibilityLabel={t('profile.appSettings')}
            onPress={onOpenSettings}>
            {({ pressed }) => (
              <View
                style={[
                  styles.settingsBtn,
                  {
                    backgroundColor: isDark
                      ? 'rgba(23, 34, 56, 0.85)'
                      : 'rgba(255, 255, 255, 0.85)',
                    borderColor: isDark ? theme.colors.border : 'rgba(217, 228, 245, 0.9)',
                  },
                  pressedStyle(pressed),
                ]}>
                <Settings
                  size={20}
                  color={isDark ? theme.colors.textPrimary : '#1E293B'}
                />
              </View>
            )}
          </ZoomLink>
        </Animated.View>

        <View
          style={[
            styles.heroSection,
            { paddingBottom: collapsedHeight * 0.72 },
          ]}>
          <View
            ref={heroSlotRef}
            onLayout={measureHeroSlot}
            style={{ width: heroLogoSize, height: heroLogoSize }}
          />
          <Animated.Text
            style={[
              styles.tagline,
              {
                color: isDark ? theme.colors.textSecondary : '#475569',
                opacity: heroSubtitleOpacity,
                transform: [
                  {
                    translateY: subtitleAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
              },
            ]}>
            {t('welcome.tagline')}
          </Animated.Text>
        </View>
      </SafeAreaView>

      {/* Shared Animated Mark + Wordmark: Launch center -> Welcome hero -> Top-left corner side-by-side */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.Image
          source={FACEONN_MARK}
          resizeMode="contain"
          accessibilityLabel="Faceonn logo"
          style={[
            styles.floatingAsset,
            {
              width: baseMarkW,
              height: baseMarkH,
              left: baseMarkCx - baseMarkW / 2,
              top: baseMarkCy - baseMarkH / 2,
              transform: [
                { translateX: markTranslateX },
                { translateY: markTranslateY },
                { scale: markScale },
              ],
            },
          ]}
        />

        <Animated.Image
          source={FACEONN_WORDMARK}
          resizeMode="contain"
          accessibilityLabel="Faceonn"
          style={[
            styles.floatingAsset,
            {
              width: baseWordW,
              height: baseWordH,
              left: baseWordCx - baseWordW / 2,
              top: baseWordCy - baseWordH / 2,
              tintColor: isDark && isSettled ? '#FFFFFF' : undefined,
              transform: [
                { translateX: wordTranslateX },
                { translateY: wordTranslateY },
                { scale: wordScale },
              ],
            },
          ]}
        />
      </View>

      {/* Single Expandable & Collapsible Bottom Sheet */}
      <Animated.View
        {...sheetPanResponder.panHandlers}
        style={[
          styles.bottomPanel,
          {
            height: expandedSheetHeight,
            backgroundColor: panelSurface,
            borderColor: panelBorder,
            opacity: panelAnim,
            transform: [{ translateY: combinedSheetTranslateY }],
          },
        ]}>
        {/* Collapsed Welcome Options Layer */}
        <Animated.View
          pointerEvents={sheetMode === 'welcome' ? 'auto' : 'none'}
          onLayout={e => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h > 200 && Math.abs(h - collapsedHeight) > 4) {
              setCollapsedHeight(h);
            }
          }}
          style={[
            styles.collapsedLayer,
            {
              paddingBottom: Math.max(insets.bottom + 18, 30),
              opacity: welcomeContentOpacity,
            },
          ]}>
          <View style={styles.panelInner}>
            <Animated.Text
              style={[
                styles.welcomeTitle,
                { color: headingColor },
                staggerStyle(headingAnim),
              ]}>
              {t('welcome.headline')}
            </Animated.Text>

            <Animated.Text
              style={[
                styles.welcomeSub,
                { color: isDark ? theme.colors.textSecondary : '#475569' },
                staggerStyle(subheadingAnim),
              ]}>
              {t('welcome.subheadline')}
            </Animated.Text>

            <View style={styles.btnStack}>
              <Animated.View style={staggerStyle(signInAnim)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.signIn')}
                  onPress={() => expandSheet('signin')}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: theme.colors.primary },
                    !theme.isAmoled && theme.shadows.clayButton,
                    pressed && styles.btnPressed,
                  ]}>
                  <Text style={styles.primaryBtnText}>{t('welcome.signIn')}</Text>
                </Pressable>
              </Animated.View>

              <Animated.View style={staggerStyle(signUpAnim)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.createAccount')}
                  onPress={() => expandSheet('signup')}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: signUpBg,
                      borderColor: signUpBorder,
                    },
                    pressed && styles.btnPressed,
                  ]}>
                  <Text style={[styles.secondaryBtnText, { color: headingColor }]}>
                    {t('welcome.createAccount')}
                  </Text>
                </Pressable>
              </Animated.View>

              <Animated.View style={staggerStyle(joinAnim)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.joinWithoutAccount')}
                  onPress={() => expandSheet('join')}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: joinBg,
                      borderColor: joinBorder,
                    },
                    pressed && styles.btnPressed,
                  ]}>
                  <Text style={[styles.secondaryBtnText, { color: headingColor }]}>
                    {t('welcome.joinWithoutAccount')}
                  </Text>
                </Pressable>
              </Animated.View>
            </View>
          </View>
        </Animated.View>

        {/* Expanded Bottom Sheet Content (Sign In / Sign Up / Join Meeting) */}
        {sheetMode !== 'welcome' ? (
          <Animated.View
            style={[styles.expandedLayer, { opacity: expandedContentOpacity }]}>
            <View style={styles.sheetNavRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Collapse sheet"
                onPress={collapseSheet}
                style={({ pressed }) => [
                  styles.collapseBtn,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                  pressed && styles.btnPressed,
                ]}>
                <ChevronLeft size={20} color={theme.colors.textPrimary} />
              </Pressable>

              <Text style={[styles.sheetTitleCentered, { color: headingColor }]}>
                {expandedTitle}
              </Text>

              <View style={styles.headerSpacer} />
            </View>

            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.flex}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onScroll={e => {
                  scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
                }}
                contentContainerStyle={[
                  styles.expandedScroll,
                  { paddingBottom: Math.max(insets.bottom + 24, 36) },
                ]}>
                <View style={styles.formMaxWidth}>
                  {sheetMode === 'signin' ? (
                    <SignInForm
                      onAuthenticated={onAuthenticated}
                      onForgotPassword={onForgotPassword}
                      onSwitchToSignUp={() => expandSheet('signup')}
                    />
                  ) : sheetMode === 'signup' ? (
                    <SignUpForm
                      onAuthenticated={onAuthenticated}
                      onSwitchToSignIn={() => expandSheet('signin')}
                    />
                  ) : (
                    <JoinMeetingForm onContinueToWaitingRoom={onWaitingRoom} />
                  )}
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  fullBg: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 20,
    paddingTop: 8,
    alignItems: 'flex-start',
    zIndex: 2,
  },
  settingsBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    fontSize: 15,
    fontWeight: '500',
    marginTop: 6,
    letterSpacing: -0.1,
  },
  bottomPanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderTopWidth: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  collapsedLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 26,
    paddingHorizontal: 24,
  },
  panelInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    alignItems: 'center',
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  welcomeSub: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 22,
    textAlign: 'center',
  },
  btnStack: {
    width: '100%',
    gap: 12,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  btnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  expandedLayer: {
    flex: 1,
  },
  sheetNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
  },
  collapseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitleCentered: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 38,
  },
  expandedScroll: {
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  formMaxWidth: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  floatingAsset: {
    position: 'absolute',
  },
});
