import { COMMON_COUNTRY_CODES, normalizePhoneNumber } from '@ping/shared';
import { registerSchema } from '@ping/validation';
import React, { useMemo, useState } from 'react';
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

interface RegisterScreenProps {
  onRegistered: (email: string) => void;
  onGoToLogin: () => void;
  onBack: () => void;
}

type FieldErrors = Partial<
  Record<'fullName' | 'username' | 'countryCode' | 'phoneNumber' | 'email' | 'password', string>
>;

export function RegisterScreen({ onRegistered, onGoToLogin, onBack }: RegisterScreenProps) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedPreview = useMemo(() => {
    if (!phoneNumber.trim()) return null;
    return normalizePhoneNumber(countryCode, phoneNumber)?.e164 ?? null;
  }, [countryCode, phoneNumber]);

  const handleSubmit = async () => {
    setFormError(null);
    setFieldErrors({});

    const parsed = registerSchema.safeParse({
      fullName,
      username,
      countryCode,
      phoneNumber,
      email,
      password,
    });

    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      const result = await mobileAuthApi.register(parsed.data);
      onRegistered(result.user.email);
    } catch (error) {
      if (error instanceof MobileApiError) {
        if (error.details) {
          const next: FieldErrors = {};
          for (const detail of error.details) {
            if (detail.field && !next[detail.field as keyof FieldErrors]) {
              next[detail.field as keyof FieldErrors] = detail.message;
            }
          }
          setFieldErrors(next);
        }
        setFormError(error.message);
      } else {
        setFormError('Unable to create account right now.');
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
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>
            Enter your details and verify your email with a 6-digit code.
          </Text>

          {formError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <MobileInput
              label="Full name"
              placeholder="Ada Lovelace"
              value={fullName}
              onChangeText={setFullName}
              error={fieldErrors.fullName}
              editable={!submitting}
            />

            <MobileInput
              label="Username"
              prefix="@"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="ada_lovelace"
              value={username}
              onChangeText={(text) => setUsername(text.toLowerCase().replace(/\s+/g, ''))}
              error={fieldErrors.username}
              hint="3–20 lowercase letters, numbers, or underscores"
              editable={!submitting}
            />

            <View style={styles.countrySection}>
              <Text style={styles.sectionLabel}>Country code</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {COMMON_COUNTRY_CODES.map((item) => {
                  const selected = countryCode === item.code;
                  return (
                    <Pressable
                      key={item.code}
                      onPress={() => setCountryCode(item.code)}
                      style={[styles.chip, selected && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {item.country} {item.code}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <MobileInput
              label="Phone number"
              keyboardType="phone-pad"
              placeholder="415 555 2671"
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              error={fieldErrors.phoneNumber ?? fieldErrors.countryCode}
              hint={
                normalizedPreview
                  ? `Normalized: ${normalizedPreview} (unverified until SMS is added)`
                  : 'Normalized to E.164 (unverified until SMS is added)'
              }
              editable={!submitting}
            />

            <MobileInput
              label="Email address"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="ada@example.com"
              value={email}
              onChangeText={setEmail}
              error={fieldErrors.email}
              editable={!submitting}
            />

            <MobileInput
              label="Password"
              allowPasswordToggle
              placeholder="8+ chars with letter & number"
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
              editable={!submitting}
            />

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.submitBtn, submitting && styles.disabled]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>Continue &amp; verify email</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Pressable onPress={onGoToLogin}>
              <Text style={styles.linkText}>Sign in</Text>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  card: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: 10,
    padding: 12,
  },
  errorBannerText: {
    color: colors.error,
    fontSize: 13,
  },
  form: {
    gap: 14,
  },
  countrySection: {
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgInput,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  chipTextSelected: {
    color: colors.accent,
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.6,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  linkText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '600',
  },
});
