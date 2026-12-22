import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';

interface ClayCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function ClayCard({
  children,
  style,
  elevated = false,
  onPress,
  accessibilityLabel,
  padding = 'md',
}: ClayCardProps) {
  const theme = useTheme();
  const paddingValue =
    padding === 'none'
      ? 0
      : padding === 'sm'
        ? theme.spacing.sm
        : padding === 'lg'
          ? theme.spacing.lg
          : theme.spacing.md;

  const baseStyle: ViewStyle = {
    backgroundColor: elevated ? theme.colors.surfaceElevated : theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: paddingValue,
    ...(elevated ? theme.shadows.clayCard : theme.shadows.claySoft),
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          pressed && [styles.pressed, { backgroundColor: theme.colors.surfacePressed }],
          style,
        ]}>
        {children}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  pressed: {
    transform: [{ scale: 0.99 }],
  },
});
