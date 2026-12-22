import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { ClayButton } from './ClayButton';
import { ClayCard } from './ClayCard';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  const theme = useTheme();

  return (
    <ClayCard style={styles.card}>
      {icon ? (
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill },
          ]}>
          {icon}
        </View>
      ) : null}
      <Text style={[theme.typography.h3, { color: theme.colors.textPrimary }, styles.title]}>
        {title}
      </Text>
      {description ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }, styles.desc]}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <ClayButton title={actionLabel} onPress={onAction} fullWidth={false} size="sm" />
        </View>
      ) : null}
    </ClayCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  iconWrap: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
  },
  desc: {
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
  },
  action: {
    marginTop: 16,
  },
});
