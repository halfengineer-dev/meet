import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme/useTheme';

interface ClayInputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function ClayInput({
  label,
  error,
  helperText,
  leftIcon,
  rightElement,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: ClayInputProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? theme.colors.danger
    : focused
      ? theme.colors.primary
      : theme.colors.border;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.textSecondary }, styles.label]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputBox,
          {
            minHeight: theme.sizes.inputHeight,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surface,
            borderColor,
            paddingHorizontal: theme.spacing.md,
          },
          focused && theme.shadows.claySoft,
        ]}>
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={theme.colors.textMuted}
          style={[
            theme.typography.body,
            styles.input,
            { color: theme.colors.textPrimary },
            style,
          ]}
          onFocus={e => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightElement ? <View style={styles.rightElement}>{rightElement}</View> : null}
      </View>
      {error ? (
        <Text style={[theme.typography.caption, { color: theme.colors.danger }, styles.metaText]}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }, styles.metaText]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  label: {
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.25,
  },
  leftIcon: {
    marginEnd: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  rightElement: {
    marginStart: 8,
  },
  metaText: {
    marginTop: 5,
  },
});
