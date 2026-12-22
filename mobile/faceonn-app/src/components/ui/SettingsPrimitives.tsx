import React, { useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/theme/useTheme';
import { pressedStyle } from '@/lib/press';
import { MaybeMorph, ZoomLink } from '@/components/morph';

/**
 * Matches finance-tracker `useTextInset` + `RowDivider` (`components/row-divider.tsx`):
 * Hairline starts directly under the row's text column and stops 16pt from the right edge.
 */
export function useTextInset(fallback = 16) {
  const [left, setLeft] = useState(fallback);
  const onLayout = (e: LayoutChangeEvent) => {
    const x = Math.round(e.nativeEvent.layout.x);
    if (x !== left) {
      setLeft(x);
    }
  };
  return { left, onLayout };
}

export function RowDivider({ left }: { left: number }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.divider,
        { left, backgroundColor: theme.colors.borderSubtle },
      ]}
    />
  );
}

export function SettingsCard({
  children,
  padded = false,
}: {
  children: React.ReactNode;
  padded?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: theme.isAmoled ? 1 : StyleSheet.hairlineWidth,
        },
        !theme.isAmoled && theme.shadows.claySoft,
        padded && styles.cardPadded,
      ]}>
      {children}
    </View>
  );
}

export function Section({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.sectionWrap}>
      {title ? (
        <Text style={[styles.sectionTitle, { color: theme.colors.textMuted }]}>
          {title}
        </Text>
      ) : null}
      <SettingsCard>{children}</SettingsCard>
    </View>
  );
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  titleMorph,
  morphIds,
  first = false,
  showChevron = true,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  titleMorph?: string;
  morphIds?: string[];
  first?: boolean;
  showChevron?: boolean;
}) {
  const theme = useTheme();
  const inset = useTextInset();

  const resolvedMorphIds = morphIds ?? (titleMorph ? [titleMorph] : []);

  const rowContent = (pressed: boolean) => (
    <View style={[styles.row, pressedStyle(pressed)]}>
      {first ? null : <RowDivider left={inset.left} />}
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
      <View style={styles.rowText} onLayout={inset.onLayout}>
        <MaybeMorph id={titleMorph} role="source">
          <Text style={[styles.rowTitle, { color: theme.colors.textPrimary }]}>
            {title}
          </Text>
        </MaybeMorph>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: theme.colors.textMuted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && showChevron ? (
        <ChevronRight size={18} color={theme.colors.textMuted} />
      ) : null}
    </View>
  );

  if (!onPress) {
    return rowContent(false);
  }

  return (
    <ZoomLink
      onPress={onPress}
      morphIds={resolvedMorphIds}
      accessibilityLabel={title}>
      {({ pressed }) => rowContent(pressed)}
    </ZoomLink>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginLeft: 4,
    letterSpacing: 0.3,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  cardPadded: {
    padding: 16,
    gap: 4,
  },
  divider: {
    position: 'absolute',
    top: 0,
    right: 16,
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconSlot: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 18,
  },
});
