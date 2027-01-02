import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { images } from '../../assets/images';
import { useAppInsets } from '../../hooks/useAppInsets';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { CustomInput } from '../../components/common/CustomInput';
import { CustomButton } from '../../components/common/CustomButton';
import { MailIcon } from '../../components/icons/VectorIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { ENV } from '../../config/env';
import { forgotPasswordApi } from '../../services/api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Props {
  onBackToLogin: () => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return 'Email address is required.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export const ForgotPasswordScreen: React.FC<Props> = ({ onBackToLogin }) => {
  const insets = useAppInsets();
  const { keyboardHeight, isKeyboardVisible } = useKeyboardHeight();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToFormEnd = React.useCallback(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  }, []);

  React.useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Guard against state updates after unmount
  const isMounted = useRef(true);
  React.useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // 1-minute (60 seconds) cooldown timer after sending reset email
  React.useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }

    const interval = setInterval(() => {
      setCooldownSeconds(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [cooldownSeconds]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------
  const handleEmailChange = (text: string) => {
    setEmail(text);
    // Clear inline error as the user corrects input
    if (emailError) {
      setEmailError(null);
    }
    // Clear result banners when the user starts editing again
    if (successMessage || errorMessage) {
      setSuccessMessage(null);
      setErrorMessage(null);
    }
  };

  const handleSendResetLink = async () => {
    // 1. Validate
    const validationError = validateEmail(email);
    if (validationError) {
      setEmailError(validationError);
      return;
    }

    // 2. Prevent duplicate submissions or submissions while blocked
    if (isLoading || cooldownSeconds > 0) {
      return;
    }

    setEmailError(null);
    setSuccessMessage(null);
    setErrorMessage(null);
    setIsLoading(true);

    try {
      // 3. Call API
      const result = await forgotPasswordApi(email);

      if (!isMounted.current) {
        return;
      }

      if (result.Status) {
        // 4a. Success path — block the button for 1 minute (60s)
        setSuccessMessage(result.Message);
        setCooldownSeconds(60);
      } else {
        // 4b. Server returned Status: false — treat as a failure
        setErrorMessage(
          result.Message ||
            'We could not process your request. Please try again.',
        );
      }
    } catch (err: unknown) {
      if (!isMounted.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.';
      setErrorMessage(message);
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  };

  // -------------------------------------------------------------------------
  // Root render
  // -------------------------------------------------------------------------
  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.keyboardContainer,
          Platform.OS === 'android' && keyboardHeight > 0
            ? { paddingBottom: keyboardHeight }
            : null,
        ]}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: insets.top + spacing.lg,
              paddingBottom: isKeyboardVisible
                ? spacing.base
                : insets.bottom + spacing.base,
              paddingLeft: Math.max(insets.left, spacing.lg),
              paddingRight: Math.max(insets.right, spacing.lg),
            },
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formPanel}>
            {/* Brand Header */}
            <View style={styles.brandHeader}>
              <Image
                source={images.logo}
                style={styles.headerLogo}
                resizeMode="contain"
              />
              <Text style={styles.brandTitleText}>{ENV.APP_NAME}</Text>
            </View>

            {/* Heading */}
            <Text style={styles.screenHeading}>Forgot Password?</Text>
            <Text style={styles.screenDescription}>
              Enter your registered email address and we'll send you
              instructions to reset your password.
            </Text>

            {/* Email Input */}
            <View style={styles.inputWrapper}>
              <CustomInput
                label="Email"
                value={email}
                onFocus={scrollToFormEnd}
                onChangeText={handleEmailChange}
                placeholder="Enter your registered email"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={<MailIcon size={18} color="#94A3B8" />}
                error={emailError ?? undefined}
                accessibilityLabel="Email address input"
              />
            </View>

            {/* Success Banner */}
            {successMessage ? (
              <View
                style={styles.successBanner}
                accessibilityLiveRegion="polite"
                accessibilityRole="alert"
              >
                <Text style={styles.successIcon}>✅</Text>
                <View style={styles.bannerTextContainer}>
                  <Text style={styles.successText}>{successMessage}</Text>
                  <Text style={styles.successHint}>
                    Check your inbox and spam folder for the reset email.
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Error Banner */}
            {errorMessage ? (
              <View
                style={styles.errorBanner}
                accessibilityLiveRegion="polite"
                accessibilityRole="alert"
              >
                <Text style={styles.errorBannerIcon}>⚠️</Text>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Send Reset Link Button */}
            <CustomButton
              title={
                cooldownSeconds > 0
                  ? `Resend in ${cooldownSeconds}s`
                  : 'Send Reset Link'
              }
              onPress={handleSendResetLink}
              loading={isLoading}
              disabled={isLoading || cooldownSeconds > 0}
              variant="primary"
              style={styles.sendButton}
              textStyle={styles.sendButtonText}
              testID="send-reset-link-button"
              accessibilityLabel={
                cooldownSeconds > 0
                  ? `Resend reset link in ${cooldownSeconds} seconds`
                  : 'Send Reset Link'
              }
            />

            {/* Back to Login */}
            <TouchableOpacity
              style={styles.backRow}
              onPress={onBackToLogin}
              activeOpacity={0.7}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel="Back to Login"
              testID="back-to-login-button"
            >
              <Text style={styles.backArrow}>←</Text>
              <Text style={styles.backText}>Back to Login</Text>
            </TouchableOpacity>

            {/* Security Banner */}
            <View style={styles.securityRow}>
              <View style={styles.cyanDot} />
              <Text style={styles.securityLockIcon}>🔒</Text>
              <Text style={styles.securityText}>Secure &amp; Encrypted</Text>
            </View>

            {/* Copyright Footer */}
            <Text style={styles.copyrightText}>
              {`© 2025 ${ENV.APP_NAME} • All Rights Reserved`}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

// ---------------------------------------------------------------------------
// Styles — mirroring LoginScreen conventions
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Form Panel
  formPanel: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
  },

  // Brand Header
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  headerLogo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: spacing.md,
  },
  brandTitleText: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.black,
    color: colors.brandRed,
    letterSpacing: 0.6,
  },

  // Screen-specific headings
  screenHeading: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.black,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    letterSpacing: 0.2,
  },
  screenDescription: {
    fontSize: typography.fontSize.base,
    color: colors.textSecondary,
    lineHeight: 21,
    marginBottom: spacing.xl,
    fontWeight: typography.fontWeight.normal,
  },

  inputWrapper: {
    marginBottom: spacing.sm,
  },

  // Success Banner
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.brandGreenLight,
    borderWidth: 1,
    borderColor: colors.brandGreen,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  successIcon: {
    fontSize: 16,
    marginRight: spacing.sm,
    marginTop: 1,
  },
  bannerTextContainer: {
    flex: 1,
  },
  successText: {
    fontSize: typography.fontSize.base,
    color: colors.brandGreenDark,
    fontWeight: typography.fontWeight.semiBold,
    lineHeight: 20,
  },
  successHint: {
    fontSize: typography.fontSize.sm,
    color: colors.brandGreenDark,
    marginTop: spacing.xs,
    fontWeight: typography.fontWeight.normal,
    lineHeight: 18,
  },

  // Error Banner
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: colors.statusDanger,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  errorBannerIcon: {
    fontSize: 15,
    marginRight: spacing.sm,
    marginTop: 1,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.fontSize.base,
    color: '#991B1B',
    fontWeight: typography.fontWeight.medium,
    lineHeight: 20,
  },

  // Send Button — uses primary (cyan) variant to distinguish from Sign In
  sendButton: {
    backgroundColor: colors.cyanPrimary,
    borderRadius: borderRadius.md,
    height: 46,
    marginBottom: spacing.base,
    marginTop: spacing.sm,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },

  // Back to Login
  backRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
    paddingVertical: spacing.xs,
  },
  backArrow: {
    fontSize: typography.fontSize.base,
    color: colors.brandGreenDark,
    marginRight: spacing.xs,
    fontWeight: typography.fontWeight.bold,
  },
  backText: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreenDark,
  },

  // Security row + copyright — identical to LoginScreen
  securityRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  cyanDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0284C7',
    marginRight: 6,
  },
  securityLockIcon: {
    fontSize: 11,
    marginRight: 5,
  },
  securityText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semiBold,
    color: '#0284C7',
    letterSpacing: 0.2,
  },
  copyrightText: {
    fontSize: typography.fontSize.xs - 1,
    color: colors.textPlaceholder,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
