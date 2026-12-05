import type { AuthUserDto } from '@ping/shared';
import { loginSchema } from '@ping/validation';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MobileInput } from '../components/FormInput';
import { PingMark } from '../components/PingMark';
import { MobileApiError, mobileAuthApi } from '../lib/api';
import { setSessionToken } from '../lib/secure-storage';
import { colors } from '../theme';

interface LoginScreenProps {
  onLoggedIn: (user: AuthUserDto) => void;
  onGoToRegister: () => void;
  onGoToVerify: (email: string) => void;
  onGoToForgotPassword: () => void;
  onBack: () => void;
}

export function LoginScreen({
  onLoggedIn,
  onGoToRegister,
  onGoToVerify,
  onGoToForgotPassword,
  onBack,
}: LoginScreenProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const handleLogin = async () => {
    setErrorMsg(null);
    setNeedsVerification(false);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your credentials');
      return;
    }

    setSubmitting(true);
    try {
      const result = await mobileAuthApi.login(parsed.data);
      if (result.sessionToken) {
        await setSessionToken(result.sessionToken);
      }
      onLoggedIn(result.user);
    } catch (error) {
      if (error instanceof MobileApiError) {
        setErrorMsg(error.message);
        if (error.code === 'ACCOUNT_NOT_VERIFIED') {
          setNeedsVerification(true);
        }
      } else {
        setErrorMsg('Unable to sign in right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.topBar}>
          <PingMark size="sm" />
          <Pressable onPress={onBack}>
            <Text style={styles.linkText}>Back</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Sign in to Ping</Text>
          <Text style={styles.subtitle}>Use your verified email address or @username.</Text>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
              {needsVerification ? (
                <Pressable
                  onPress={() =>
                    onGoToVerify(identifier.includes('@') ? identifier.trim().toLowerCase() : '')
                  }
                  style={styles.verifyJump}
                >
                  <Text style={styles.linkText}>Verify email now →</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <MobileInput
            label="Email or username"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="ada@example.com or ada_lovelace"
            value={identifier}
            onChangeText={setIdentifier}
            editable={!submitting}
          />

          <MobileInput
            label="Password"
            allowPasswordToggle
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            editable={!submitting}
          />

          <View style={styles.forgotRow}>
            <Pressable onPress={onGoToForgotPassword}>
              <Text style={styles.mutedLink}>Forgot password?</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleLogin}
            disabled={submitting}
            style={[styles.submitBtn, submitting && styles.disabled]}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Sign in</Text>
            )}
          </Pressable>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New to Ping? </Text>
            <Pressable onPress={onGoToRegister}>
              <Text style={styles.linkText}>Create account</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgCanvas },
  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 20,
    backgroundColor: colors.bgCanvas,
  },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  title: { color: colors.textPrimary, fontSize: 22, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  errorText: { color: colors.error, fontSize: 13 },
  verifyJump: { paddingTop: 2 },
  forgotRow: { alignItems: 'flex-end' },
  mutedLink: { color: colors.textSecondary, fontSize: 12 },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  footerText: { color: colors.textSecondary, fontSize: 13 },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
});
