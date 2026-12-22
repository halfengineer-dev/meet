import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { useAppTranslation } from '@/i18n/useAppTranslation';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useTheme } from '@/theme/useTheme';

export function OfflineBanner() {
  const { t } = useAppTranslation();
  const theme = useTheme();
  const isConnected = useDeviceStore(state => state.isConnected);

  if (isConnected) {
    return null;
  }

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors.warningSoft,
          borderBottomColor: theme.colors.warning,
        },
      ]}>
      <WifiOff size={16} color={theme.colors.warning} />
      <Text style={[theme.typography.caption, { color: theme.colors.textPrimary }, styles.text]}>
        {t('common.offlineBanner')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  text: {
    flexShrink: 1,
  },
});
