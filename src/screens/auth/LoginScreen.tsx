import React, { useState, useRef, useEffect, useCallback } from 'react';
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
import { Checkbox } from '../../components/common/Checkbox';
import {
  MailIcon,
  LockIcon,
  EyeIcon,
} from '../../components/icons/VectorIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { ENV } from '../../config/env';
import { useAuth } from '../../context/AuthContext';

interface LoginScreenProps {
  onForgotPassword?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onForgotPassword }) => {
  const { login } = useAuth();
  const insets = useAppInsets();
  const { keyboardHeight, isKeyboardVisible } = useKeyboardHeight();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToFormEnd = useCallback(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignIn = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Email address is required.');
      return;
    }
    if (!password) {
      setErrorMessage('Password is required.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      await login(trimmedEmail, password, rememberMe);
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Login failed. Please check your credentials.',
      );
    } finally {
      setIsLoading(false);
    }
  };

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

            {/* Email Input */}
            <CustomInput
              label="Email Address"
              value={email}
              onFocus={scrollToFormEnd}
              onChangeText={text => {
                setEmail(text);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Enter Email"
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon={<MailIcon size={18} color="#94A3B8" />}
              testID="login-email-input"
            />

            {/* Password Input */}
            <CustomInput
              label="Password"
              value={password}
              onFocus={scrollToFormEnd}
              onChangeText={text => {
                setPassword(text);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Enter password"
              secureTextEntry={!showPassword}
              leftIcon={<LockIcon size={18} color="#94A3B8" />}
              rightIcon={
                <EyeIcon size={18} color="#94A3B8" visible={showPassword} />
              }
              onRightIconPress={() => setShowPassword(!showPassword)}
              testID="login-password-input"
            />

            {/* Remember Me & Forgot Password Row */}
            <View style={styles.optionsRow}>
              <Checkbox
                label="Remember me"
                checked={rememberMe}
                onToggle={setRememberMe}
              />
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={onForgotPassword}
                testID="forgot-password-button"
                accessibilityRole="button"
                accessibilityLabel="Forgot password?"
              >
                <Text style={styles.forgotPasswordText}>Forgot password?</Text>
              </TouchableOpacity>
            </View>

            {/* Error Banner */}
            {errorMessage ? (
              <View
                style={styles.errorBanner}
                accessibilityLiveRegion="polite"
                accessibilityRole="alert"
                testID="login-error-banner"
              >
                <Text style={styles.errorBannerIcon}>⚠️</Text>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Sign In Button */}
            <CustomButton
              title="Sign In"
              onPress={handleSignIn}
              loading={isLoading}
              disabled={isLoading}
              variant="success"
              style={styles.signInButton}
              textStyle={styles.signInButtonText}
              testID="login-sign-in-button"
            />

            {/* Security Banner */}
            <View style={styles.securityRow}>
              <View style={styles.cyanDot} />
              <Text style={styles.securityLockIcon}>🔒</Text>
              <Text style={styles.securityText}>Secure & Encrypted</Text>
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
  formPanel: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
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
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  forgotPasswordText: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreenDark,
  },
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
  signInButton: {
    backgroundColor: colors.brandGreen,
    borderRadius: borderRadius.md,
    height: 46,
    marginBottom: spacing.xl,
  },
  signInButtonText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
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
