import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { Morph } from './Morph';

/**
 * Matches finance-tracker `PageTitle` (`components/page-title.tsx`):
 * The screen's own 34pt bold title that the originating row's title flies into.
 */
export function PageTitle({
  title,
  morph,
}: {
  title: string;
  morph?: string;
}) {
  const theme = useTheme();
  const heading = (
    <Text
      style={[styles.title, { color: theme.colors.textPrimary }]}
      numberOfLines={2}
      accessibilityRole="header">
      {title}
    </Text>
  );

  if (!morph) {
    return heading;
  }

  return (
    <Morph id={morph} role="target" style={styles.hug}>
      {heading}
    </Morph>
  );
}

const styles = StyleSheet.create({
  hug: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  title: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginBottom: 8,
  },
});
