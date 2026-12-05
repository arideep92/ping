import { AUTH_CONSTANTS, type AuthUserDto } from '@ping/shared';
import { verifyEmailSchema } from '@ping/validation';
import React, { useEffect, useState } from 'react';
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

interface VerifyEmailScreenProps {
  initialEmail: string;
  onVerified: (user: AuthUserDto) => void;
  onBack: () => void;
}

export function VerifyEmailScreen({ initialEmail, onVerified, onBack }: VerifyEmailScreenProps) {
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(
    initialEmail ? AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS : 0,
  );
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = verifyEmailSchema.safeParse({ email, otp });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your email and 6-digit code');
      return;
    }

    setSubmitting(true);
    try {
      const result = await mobileAuthApi.verifyEmail(parsed.data);
      if (result.sessionToken) {
        await setSessionToken(result.sessionToken);
      }
      onVerified(result.user);
    } catch (error) {
      setErrorMsg(error instanceof MobileApiError ? error.message : 'Unable to verify code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Enter your email address first.');
      return;
    }

    setResending(true);
    try {
      const res = await mobileAuthApi.sendOtp({
        email: email.trim().toLowerCase(),
        purpose: 'EMAIL_VERIFICATION',
      });
      setCooldown(res.cooldownSeconds);
      setInfoMsg('A fresh 6-digit verification code has been sent.');
    } catch (error) {
      if (error instanceof MobileApiError) {
        if (error.retryAfterSeconds) setCooldown(error.retryAfterSeconds);
        setErrorMsg(error.message);
      } else {
        setErrorMsg('Unable to resend code.');
      }
    } finally {
      setResending(false);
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
          <Text style={styles.title}>Verify your email</Text>
          <Text style={styles.subtitle}>
            Enter the 6-digit code sent to your inbox. Codes expire in 5 minutes and are single-use.
          </Text>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {infoMsg ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{infoMsg}</Text>
            </View>
          ) : null}

          <MobileInput
            label="Email address"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            editable={!submitting}
          />

          <MobileInput
            label="6-digit code"
            keyboardType="number-pad"
            maxLength={6}
            placeholder="000000"
            value={otp}
            onChangeText={(text) => setOtp(text.replace(/\D/g, '').slice(0, 6))}
            style={styles.otpInput}
            editable={!submitting}
          />

          <Pressable
            onPress={handleVerify}
            disabled={submitting || otp.length < 6}
            style={[styles.submitBtn, (submitting || otp.length < 6) && styles.disabled]}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Verify &amp; continue</Text>
            )}
          </Pressable>

          <View style={styles.resendRow}>
            <Text style={styles.mutedText}>Didn&apos;t receive a code?</Text>
            <Pressable onPress={handleResend} disabled={resending || cooldown > 0}>
              <Text style={[styles.linkText, (resending || cooldown > 0) && styles.disabledText]}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </Text>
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
  },
  errorText: { color: colors.error, fontSize: 13 },
  successBanner: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: 10,
    padding: 12,
  },
  successText: { color: colors.success, fontSize: 13 },
  otpInput: {
    letterSpacing: 8,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  mutedText: { color: colors.textMuted, fontSize: 13 },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  disabledText: { color: colors.textMuted },
});
