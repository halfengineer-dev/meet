import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Info,
  Link2,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { authService } from '@/api/authService';
import { meetingService } from '@/api/meetingService';
import { normalizeAxiosError } from '@/api/client';
import { getEnvConfig } from '@/config/env';
import { useAuthStore } from '@/store/useAuthStore';
import { useMeetingStore } from '@/store/useMeetingStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { parseMeetingInput } from '@/utils/deepLink';
import { ClayButton } from '@/components/ui/ClayButton';
import { ClayInput } from '@/components/ui/ClayInput';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.14 7.21 24 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.02A11.99 11.99 0 0 0 0 12c0 1.93.46 3.76 1.02 5.16l4.01-3.14z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.86 1.02 6.84l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75z"
      />
    </Svg>
  );
}

function AppleLogo({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </Svg>
  );
}

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function SignInForm({
  prefillEmail,
  onAuthenticated,
  onForgotPassword,
  onSwitchToSignUp,
}: {
  prefillEmail?: string;
  onAuthenticated: () => void;
  onForgotPassword: (email: string) => void;
  onSwitchToSignUp: () => void;
}) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const setSession = useAuthStore(state => state.setSession);
  const sessionError = useAuthStore(state => state.sessionError);
  const clearSessionError = useAuthStore(state => state.clearError);
  const rememberEmail = usePreferencesStore(state => state.rememberEmail);
  const savedEmail = usePreferencesStore(state => state.savedEmail);
  const setRememberEmail = usePreferencesStore(state => state.setRememberEmail);

  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [socialNotice, setSocialNotice] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: prefillEmail || (rememberEmail ? savedEmail : ''),
      password: '',
    },
  });

  const emailValue = watch('email');

  const onSubmit = async (values: LoginFormValues) => {
    setApiError(null);
    setSocialNotice(null);
    clearSessionError();
    try {
      const response = await authService.login(values.email, values.password);
      if (rememberEmail) {
        setRememberEmail(true, values.email.trim().toLowerCase());
      }
      await setSession(response);
      onAuthenticated();
    } catch (err) {
      setApiError(normalizeAxiosError(err).message);
    }
  };

  const handleSocialNotice = (provider: 'Google' | 'Apple') => {
    setApiError(null);
    setSocialNotice(
      `${provider} sign-in requires ${provider} OAuth configuration on this Faceonn workspace. Please sign in with your email and password below.`,
    );
  };

  const isDark = theme.mode === 'dark';
  const appleBg = isDark ? '#FFFFFF' : '#000000';
  const appleText = isDark ? '#000000' : '#FFFFFF';
  const googleBg = theme.isAmoled
    ? '#0A0E16'
    : isDark
      ? '#172238'
      : '#FFFFFF';

  return (
    <View style={styles.formRoot}>
      {apiError || sessionError ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.alertBox,
            { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
          ]}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>
            {apiError || sessionError}
          </Text>
        </View>
      ) : null}

      {socialNotice ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.infoBox,
            { backgroundColor: theme.colors.infoSoft, borderColor: theme.colors.info },
          ]}>
          <Info size={16} color={theme.colors.info} />
          <Text style={[theme.typography.bodySmall, styles.flex, { color: theme.colors.textPrimary }]}>
            {socialNotice}
          </Text>
        </View>
      ) : null}

      {/* Email & Password Sign In */}
      <View style={styles.fields}>
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <ClayInput
              label={t('auth.email')}
              placeholder={t('auth.emailPlaceholder')}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.email?.message}
              leftIcon={<Mail size={18} color={theme.colors.textMuted} />}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <ClayInput
              label={t('auth.password')}
              placeholder={t('auth.passwordPlaceholder')}
              secureTextEntry={!showPassword}
              textContentType="password"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
              leftIcon={<Lock size={18} color={theme.colors.textMuted} />}
              rightElement={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword(v => !v)}
                  hitSlop={10}>
                  {showPassword ? (
                    <EyeOff size={18} color={theme.colors.textMuted} />
                  ) : (
                    <Eye size={18} color={theme.colors.textMuted} />
                  )}
                </Pressable>
              }
            />
          )}
        />
      </View>

      <View style={styles.optionsRow}>
        <View style={styles.rememberRow}>
          <Switch
            value={rememberEmail}
            onValueChange={val => setRememberEmail(val, val ? emailValue : undefined)}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
          />
          <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
            {t('auth.rememberAccount')}
          </Text>
        </View>
        <Pressable onPress={() => onForgotPassword(emailValue)} hitSlop={8}>
          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.primary }]}>
            {t('auth.forgotPassword')}
          </Text>
        </Pressable>
      </View>

      <ClayButton
        title={t('auth.signInButton')}
        size="lg"
        loading={isSubmitting}
        onPress={handleSubmit(onSubmit)}
      />

      {/* Divider */}
      <View style={styles.orRow}>
        <View style={[styles.orLine, { backgroundColor: theme.colors.border }]} />
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>or</Text>
        <View style={[styles.orLine, { backgroundColor: theme.colors.border }]} />
      </View>

      {/* Continue with Google & Continue with Apple ONLY */}
      <View style={styles.socialStack}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          onPress={() => handleSocialNotice('Google')}
          style={({ pressed }) => [
            styles.socialBtn,
            {
              backgroundColor: googleBg,
              borderColor: theme.colors.border,
            },
            pressed && styles.btnPressed,
          ]}>
          <GoogleLogo size={18} />
          <Text style={[styles.socialBtnText, { color: theme.colors.textPrimary }]}>
            Continue with Google
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          onPress={() => handleSocialNotice('Apple')}
          style={({ pressed }) => [
            styles.socialBtn,
            {
              backgroundColor: appleBg,
              borderColor: appleBg,
            },
            pressed && styles.btnPressed,
          ]}>
          <AppleLogo color={appleText} size={18} />
          <Text style={[styles.socialBtnText, { color: appleText }]}>
            Continue with Apple
          </Text>
        </Pressable>
      </View>

      <View style={styles.bottomLinkRow}>
        <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
          {t('auth.noAccount')}{' '}
        </Text>
        <Pressable accessibilityRole="button" onPress={onSwitchToSignUp}>
          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.primary }]}>
            {t('welcome.createAccount')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const emailStepSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const detailsStepSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine(data => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type DetailsStepValues = z.infer<typeof detailsStepSchema>;

export function SignUpForm({
  onAuthenticated,
  onSwitchToSignIn,
}: {
  onAuthenticated: () => void;
  onSwitchToSignIn: () => void;
}) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const env = getEnvConfig();
  const setSession = useAuthStore(state => state.setSession);

  const [step, setStep] = useState<'email' | 'details'>('email');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [socialNotice, setSocialNotice] = useState<string | null>(null);
  const [signupDisabled, setSignupDisabled] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DetailsStepValues>({
    resolver: zodResolver(detailsStepSchema),
    defaultValues: {
      name: '',
      password: '',
      confirmPassword: '',
    },
  });

  const handleContinueEmail = () => {
    setEmailError(null);
    setSocialNotice(null);
    const parsed = emailStepSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message || 'Please enter a valid email address');
      return;
    }
    setEmail(parsed.data.email);
    setStep('details');
  };

  const onSubmitDetails = async (values: DetailsStepValues) => {
    setApiError(null);
    setSignupDisabled(false);
    try {
      const response = await authService.register({
        name: values.name,
        email,
        password: values.password,
      });
      await setSession(response);
      onAuthenticated();
    } catch (err) {
      const normalized = normalizeAxiosError(err);
      if (normalized.code === 'SIGNUP_DISABLED' || normalized.status === 403) {
        setSignupDisabled(true);
      }
      setApiError(normalized.message);
    }
  };

  const handleSocialSignUp = (provider: 'Apple' | 'Google') => {
    setEmailError(null);
    setApiError(null);
    setSocialNotice(
      `${provider} sign-up requires ${provider} OAuth configuration on this Faceonn workspace. You can enter your email above or sign in below.`,
    );
  };

  const isDark = theme.mode === 'dark';
  const rowSurface = theme.isAmoled
    ? '#0D1119'
    : isDark
      ? '#1E293B'
      : '#F1F5FA';
  const rowBorder = theme.isAmoled
    ? '#1B2434'
    : isDark
      ? '#2D3B52'
      : '#E2E8F0';
  const appleIconColor = isDark ? '#FFFFFF' : '#0F172A';
  const canContinue = email.trim().length > 0;

  if (step === 'details') {
    return (
      <View style={styles.formRoot}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setStep('email');
            setApiError(null);
          }}
          style={styles.backToEmailRow}>
          <ArrowLeft size={16} color={theme.colors.primary} />
          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.primary }]}>
            {email}
          </Text>
        </Pressable>

        {apiError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.alertBox,
              { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
            ]}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>
              {apiError}
            </Text>
          </View>
        ) : null}

        <View style={styles.fields}>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <ClayInput
                label={t('auth.fullName')}
                placeholder={t('auth.fullNamePlaceholder')}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.name?.message}
                leftIcon={<UserIcon size={18} color={theme.colors.textMuted} />}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <ClayInput
                label={t('auth.password')}
                placeholder={t('auth.passwordPlaceholder')}
                secureTextEntry
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.password?.message}
                leftIcon={<Lock size={18} color={theme.colors.textMuted} />}
              />
            )}
          />

          <Controller
            control={control}
            name="confirmPassword"
            render={({ field: { onChange, onBlur, value } }) => (
              <ClayInput
                label={t('auth.confirmPassword')}
                placeholder={t('auth.passwordPlaceholder')}
                secureTextEntry
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.confirmPassword?.message}
                leftIcon={<Lock size={18} color={theme.colors.textMuted} />}
              />
            )}
          />
        </View>

        <View style={styles.submitWrap}>
          <ClayButton
            title={t('auth.createAccountButton')}
            size="lg"
            loading={isSubmitting}
            onPress={handleSubmit(onSubmitDetails)}
          />
        </View>

        {signupDisabled ? (
          <View style={styles.altActions}>
            <ClayButton
              title={t('welcome.signIn')}
              variant="secondary"
              onPress={onSwitchToSignIn}
            />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.formRoot}>
      <Text style={[styles.sectionCaption, { color: theme.colors.textMuted }]}>
        ENTER YOUR EMAIL ADDRESS
      </Text>

      <View
        style={[
          styles.inlineInputRow,
          {
            backgroundColor: rowSurface,
            borderColor: emailError ? theme.colors.danger : rowBorder,
          },
        ]}>
        <Text style={[styles.inlineInputLabel, { color: theme.colors.textPrimary }]}>
          Email
        </Text>
        <TextInput
          accessibilityLabel="Email"
          placeholder="user@example.com"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="done"
          value={email}
          onChangeText={val => {
            setEmail(val);
            if (emailError) setEmailError(null);
          }}
          onSubmitEditing={handleContinueEmail}
          style={[styles.inlineTextInput, { color: theme.colors.textPrimary }]}
        />
      </View>

      {emailError ? (
        <Text style={[theme.typography.caption, styles.emailErrText, { color: theme.colors.danger }]}>
          {emailError}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue"
        onPress={handleContinueEmail}
        style={({ pressed }) => [
          styles.continueBtn,
          {
            backgroundColor: canContinue
              ? theme.colors.primary
              : isDark
                ? '#1E3A6E'
                : '#93B4F5',
          },
          pressed && styles.btnPressed,
        ]}>
        <Text style={styles.continueBtnText}>Continue</Text>
      </Pressable>

      <Text style={[styles.legalText, { color: theme.colors.textMuted }]}>
        By proceeding, I agree to the{' '}
        <Text
          style={{ color: theme.colors.primary }}
          onPress={() => Linking.openURL(env.privacyPolicyUrl).catch(() => {})}>
          Faceonn Privacy Policy
        </Text>{' '}
        and{' '}
        <Text
          style={{ color: theme.colors.primary }}
          onPress={() => Linking.openURL(env.termsUrl).catch(() => {})}>
          Terms of Service
        </Text>
        .
      </Text>

      {socialNotice ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.infoBox,
            styles.socialNoticeBox,
            { backgroundColor: theme.colors.infoSoft, borderColor: theme.colors.info },
          ]}>
          <Info size={16} color={theme.colors.info} />
          <Text style={[theme.typography.bodySmall, styles.flex, { color: theme.colors.textPrimary }]}>
            {socialNotice}
          </Text>
        </View>
      ) : null}

      <Text
        style={[
          styles.sectionCaption,
          styles.methodCaption,
          { color: theme.colors.textMuted },
        ]}>
        OR SELECT YOUR SIGN UP METHOD
      </Text>

      <View style={styles.methodStack}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          onPress={() => handleSocialSignUp('Apple')}
          style={({ pressed }) => [
            styles.methodRow,
            {
              backgroundColor: rowSurface,
              borderColor: rowBorder,
            },
            pressed && styles.btnPressed,
          ]}>
          <AppleLogo color={appleIconColor} size={19} />
          <Text style={[styles.methodText, { color: theme.colors.textPrimary }]}>
            Continue with Apple
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          onPress={() => handleSocialSignUp('Google')}
          style={({ pressed }) => [
            styles.methodRow,
            {
              backgroundColor: rowSurface,
              borderColor: rowBorder,
            },
            pressed && styles.btnPressed,
          ]}>
          <GoogleLogo size={18} />
          <Text style={[styles.methodText, { color: theme.colors.textPrimary }]}>
            Continue with Google
          </Text>
        </Pressable>
      </View>

      <View style={styles.bottomLinkRow}>
        <Text style={[theme.typography.bodySmall, { color: theme.colors.textSecondary }]}>
          Already have an account?{' '}
        </Text>
        <Pressable accessibilityRole="button" onPress={onSwitchToSignIn}>
          <Text style={[theme.typography.bodySmallMedium, { color: theme.colors.primary }]}>
            {t('welcome.signIn')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function JoinMeetingForm({
  initialRoomId,
  initialPasscode,
  onContinueToWaitingRoom,
}: {
  initialRoomId?: string;
  initialPasscode?: string;
  onContinueToWaitingRoom: (params: { roomId: string; passcode?: string }) => void;
}) {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const user = useAuthStore(state => state.user);
  const guestDisplayName = usePreferencesStore(state => state.guestDisplayName);
  const setGuestDisplayName = usePreferencesStore(state => state.setGuestDisplayName);
  const setPublicInfo = useMeetingStore(state => state.setPublicInfo);

  const [input, setInput] = useState(initialRoomId || '');
  const [passcode, setPasscode] = useState(initialPasscode || '');
  const [guestName, setGuestName] = useState(guestDisplayName || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleContinue = async () => {
    setError(null);
    const parsed = parseMeetingInput(input);
    if (!parsed) {
      setError('Enter a valid Faceonn meeting link or room ID (e.g. abc-def-ghi).');
      return;
    }

    if (!user && !guestName.trim()) {
      setError('Please enter your display name to join as a guest.');
      return;
    }

    if (!user && guestName.trim()) {
      setGuestDisplayName(guestName.trim());
    }

    setLoading(true);
    try {
      const info = await meetingService.getPublicInfo(parsed.roomId);
      setPublicInfo(info);
      onContinueToWaitingRoom({
        roomId: parsed.roomId,
        passcode: passcode.trim() || parsed.passcode,
      });
    } catch (err) {
      setError(normalizeAxiosError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.formRoot}>
      <View style={styles.fields}>
        <ClayInput
          label="Meeting Link or ID"
          placeholder={t('meetings.roomInputPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          value={input}
          onChangeText={setInput}
          leftIcon={<Link2 size={18} color={theme.colors.textMuted} />}
        />

        {!user ? (
          <ClayInput
            label={t('meetings.displayName')}
            placeholder="Your name"
            value={guestName}
            onChangeText={setGuestName}
            leftIcon={<UserIcon size={18} color={theme.colors.textMuted} />}
          />
        ) : null}

        <ClayInput
          label={t('meetings.passcode')}
          placeholder="Optional"
          value={passcode}
          onChangeText={setPasscode}
          leftIcon={<Lock size={18} color={theme.colors.textMuted} />}
        />
      </View>

      {error ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.alertBox,
            styles.joinError,
            { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
          ]}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.danger }]}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.submitWrap}>
        <ClayButton
          title={t('meetings.validateAndContinue')}
          size="lg"
          loading={loading}
          onPress={handleContinue}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formRoot: {
    width: '100%',
  },
  flex: {
    flex: 1,
  },
  fields: {
    gap: 14,
  },
  alertBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 16,
    flexWrap: 'wrap',
    gap: 8,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 16,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  socialStack: {
    gap: 10,
  },
  socialBtn: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  socialBtnText: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  sectionCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.45,
    marginBottom: 8,
    marginLeft: 4,
  },
  inlineInputRow: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  inlineInputLabel: {
    fontSize: 15.5,
    fontWeight: '500',
  },
  inlineTextInput: {
    flex: 1,
    fontSize: 15.5,
    paddingVertical: 0,
  },
  emailErrText: {
    marginTop: 6,
    marginLeft: 4,
  },
  continueBtn: {
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  legalText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 14,
  },
  socialNoticeBox: {
    marginTop: 14,
    marginBottom: 0,
  },
  methodCaption: {
    marginTop: 28,
  },
  methodStack: {
    gap: 12,
  },
  methodRow: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  methodText: {
    fontSize: 16,
    fontWeight: '500',
  },
  backToEmailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  btnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  submitWrap: {
    marginTop: 18,
  },
  altActions: {
    marginTop: 10,
  },
  joinError: {
    marginTop: 14,
    marginBottom: 0,
  },
  bottomLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
    paddingBottom: 6,
  },
});
