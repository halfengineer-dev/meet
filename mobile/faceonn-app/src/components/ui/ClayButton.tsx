import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme/useTheme';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ClayButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export function ClayButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  fullWidth = true,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}: ClayButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const height =
    size === 'sm' ? theme.sizes.buttonSm : size === 'lg' ? theme.sizes.buttonLg : theme.sizes.buttonMd;

  const bgMap: Record<Variant, string> = {
    primary: theme.colors.primary,
    secondary: theme.colors.primarySoft,
    outline: theme.colors.surface,
    ghost: 'transparent',
    danger: theme.colors.danger,
  };

  const textColorMap: Record<Variant, string> = {
    primary: theme.colors.primaryText,
    secondary: theme.colors.primary,
    outline: theme.colors.textPrimary,
    ghost: theme.colors.primary,
    danger: '#FFFFFF',
  };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          minWidth: theme.sizes.minTouchTarget,
          borderRadius: theme.radius.md,
          backgroundColor: bgMap[variant],
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: variant === 'outline' ? theme.colors.border : 'transparent',
          paddingHorizontal: size === 'sm' ? theme.spacing.md : theme.spacing.lg,
          width: fullWidth ? '100%' : undefined,
        },
        variant === 'primary' && !isDisabled ? theme.shadows.clayButton : undefined,
        pressed && !isDisabled ? styles.pressed : undefined,
        isDisabled ? styles.disabled : undefined,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={textColorMap[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          <Text
            numberOfLines={1}
            style={[
              size === 'sm' ? theme.typography.bodySmallMedium : theme.typography.title,
              { color: textColorMap[variant] },
              textStyle,
            ]}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    marginEnd: 8,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.55,
  },
});
