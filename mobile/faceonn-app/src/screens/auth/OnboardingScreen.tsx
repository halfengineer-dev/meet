import React, { useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { Calendar, Captions, Lock, Users, Video } from 'lucide-react-native';
import { RootStackParamList } from '@/navigation/types';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ClayCard } from '@/components/ui/ClayCard';
import { ClayButton } from '@/components/ui/ClayButton';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { usePreferencesStore } from '@/store/usePreferencesStore';

type Props = StackScreenProps<RootStackParamList, 'Onboarding'>;

export function OnboardingScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const { width } = useWindowDimensions();
  const setOnboardingCompleted = usePreferencesStore(state => state.setOnboardingCompleted);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<FlatList>(null);

  const slideWidth = Math.min(width - 32, theme.sizes.maxContentWidth);

  const slides = [
    {
      key: 'video',
      title: t('onboarding.slide1Title'),
      body: t('onboarding.slide1Body'),
      icon: <Video size={44} color={theme.colors.primary} />,
      tint: theme.colors.primarySoft,
    },
    {
      key: 'schedule',
      title: t('onboarding.slide2Title'),
      body: t('onboarding.slide2Body'),
      icon: <Calendar size={44} color={theme.colors.info} />,
      tint: theme.colors.infoSoft,
    },
    {
      key: 'collab',
      title: t('onboarding.slide3Title'),
      body: t('onboarding.slide3Body'),
      icon: <Users size={44} color={theme.colors.success} />,
      tint: theme.colors.successSoft,
    },
    {
      key: 'security',
      title: t('onboarding.slide4Title'),
      body: t('onboarding.slide4Body'),
      icon: <Lock size={44} color={theme.colors.warning} />,
      tint: theme.colors.warningSoft,
    },
    {
      key: 'captions',
      title: t('onboarding.slide5Title'),
      body: t('onboarding.slide5Body'),
      icon: <Captions size={44} color={theme.colors.primary} />,
      tint: theme.colors.primarySoft,
    },
  ];

  const handleComplete = () => {
    setOnboardingCompleted(true);
    navigation.replace('PermissionsIntro', { nextRoute: 'Welcome' });
  };

  const handleNext = () => {
    if (activeIndex < slides.length - 1) {
      const next = activeIndex + 1;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      setActiveIndex(next);
    } else {
      handleComplete();
    }
  };

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / slideWidth);
    if (idx >= 0 && idx < slides.length) {
      setActiveIndex(idx);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topBar}>
        <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }]}>Faceonn</Text>
        <ClayButton
          title={t('common.skip')}
          variant="ghost"
          size="sm"
          fullWidth={false}
          onPress={handleComplete}
        />
      </View>

      <View style={styles.carouselWrap}>
        <FlatList
          ref={listRef}
          data={slides}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={item => item.key}
          onMomentumScrollEnd={onMomentumEnd}
          getItemLayout={(_, index) => ({
            length: slideWidth,
            offset: slideWidth * index,
            index,
          })}
          renderItem={({ item }) => (
            <View style={{ width: slideWidth, paddingVertical: 12 }}>
              <ClayCard elevated style={styles.slideCard}>
                <View style={[styles.iconCircle, { backgroundColor: item.tint }]}>{item.icon}</View>
                <Text style={[theme.typography.h1, { color: theme.colors.textPrimary }, styles.slideTitle]}>
                  {item.title}
                </Text>
                <Text style={[theme.typography.body, { color: theme.colors.textSecondary }, styles.slideBody]}>
                  {item.body}
                </Text>
              </ClayCard>
            </View>
          )}
        />
      </View>

      <View style={styles.dotsRow}>
        {slides.map((s, idx) => (
          <View
            key={s.key}
            style={[
              styles.dot,
              {
                width: idx === activeIndex ? 24 : 8,
                backgroundColor: idx === activeIndex ? theme.colors.primary : theme.colors.border,
              },
            ]}
          />
        ))}
      </View>

      <View style={styles.footer}>
        <ClayButton
          title={activeIndex === slides.length - 1 ? t('onboarding.getStarted') : t('common.next')}
          size="lg"
          onPress={handleNext}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  carouselWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  slideCard: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  iconCircle: {
    width: 92,
    height: 92,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  slideTitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  slideBody: {
    textAlign: 'center',
    lineHeight: 23,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  dot: {
    height: 8,
    borderRadius: 99,
  },
  footer: {
    paddingBottom: 24,
  },
});
