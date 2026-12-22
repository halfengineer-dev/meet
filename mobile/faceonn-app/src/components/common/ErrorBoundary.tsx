import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { logger } from '@/utils/logger';
import { palette, radius, spacing, typography } from '@/theme/tokens';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected render error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logger.error('ErrorBoundary', 'Uncaught UI error', {
      message: error.message,
      componentStack: info.componentStack?.slice(0, 500),
    });
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.subtitle}>
            Faceonn encountered an unexpected display error. Your session and meeting data remain safe.
          </Text>
          {__DEV__ && <Text style={styles.debugText}>{this.state.errorMessage}</Text>}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={this.handleReset}
            style={styles.button}>
            <Text style={styles.buttonText}>Recover Screen</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.lightBg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: palette.lightSurface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.lightBorder,
    padding: spacing.xl,
  },
  title: {
    ...typography.h2,
    color: palette.lightTextPrimary,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: palette.lightTextSecondary,
    marginBottom: spacing.lg,
  },
  debugText: {
    ...typography.caption,
    color: palette.danger,
    marginBottom: spacing.lg,
  },
  button: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: palette.brand500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    ...typography.title,
    color: palette.white,
  },
});
