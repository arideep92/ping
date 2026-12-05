import { confirmPasswordResetSchema, requestPasswordResetSchema } from '@ping/validation';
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
import { colors } from '../theme';

interface ForgotPasswordScreenProps {
  onDone: () => void;
  onBack: () => void;
}

export function ForgotPasswordScreen({ onDone, onBack }: ForgotPasswordScreenProps) {
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleRequest = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const parsed = requestPasswordResetSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid email');
      return;
    }

    setSubmitting(true);
    try {
      const res = await mobileAuthApi.requestPasswordReset(parsed.data);
      setEmail(parsed.data.email);
      setInfoMsg(res.message);
      setStep('confirm');
    } catch (error) {
      setErrorMsg(
        error instanceof MobileApiError ? error.message : 'Unable to send recovery code.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const parsed = confirmPasswordResetSchema.safeParse({ email, otp, newPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check the code and new password');
      return;
    }

    setSubmitting(true);
    try {
      await mobileAuthApi.confirmPasswordReset(parsed.data);
      onDone();
    } catch (error) {
      setErrorMsg(error instanceof MobileApiError ? error.message : 'Unable to reset password.');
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
          <Text style={styles.title}>Reset password</Text>
          <Text style={styles.subtitle}>
            {step === 'request'
              ? 'Request a 6-digit recovery code to your verified email.'
              : 'Enter the 6-digit code and your new password.'}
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

          {step === 'request' ? (
            <>
              <MobileInput
                label="Email address"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                editable={!submitting}
              />
              <Pressable
                onPress={handleRequest}
                disabled={submitting}
                style={[styles.submitBtn, submitting && styles.disabled]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Send recovery code</Text>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <MobileInput
                label="6-digit recovery code"
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={(text) => setOtp(text.replace(/\D/g, '').slice(0, 6))}
                editable={!submitting}
              />
              <MobileInput
                label="New password"
                allowPasswordToggle
                placeholder="8+ chars with letter & number"
                value={newPassword}
                onChangeText={setNewPassword}
                editable={!submitting}
              />
              <Pressable
                onPress={handleConfirm}
                disabled={submitting}
                style={[styles.submitBtn, submitting && styles.disabled]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Update password</Text>
                )}
              </Pressable>
            </>
          )}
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
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
});
