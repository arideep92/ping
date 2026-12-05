import { AUTH_CONSTANTS, type AuthUserDto } from '@ping/shared';
import { updateProfileSchema } from '@ping/validation';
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
import { clearSessionToken } from '../lib/secure-storage';
import { colors } from '../theme';

interface ProfileSetupScreenProps {
  user: AuthUserDto;
  onUserUpdated: (user: AuthUserDto) => void;
  onSignedOut: () => void;
}

export function ProfileSetupScreen({ user, onUserUpdated, onSignedOut }: ProfileSetupScreenProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [bio, setBio] = useState(user.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async () => {
    setErrorMsg(null);
    setSavedMsg(null);

    const parsed = updateProfileSchema.safeParse({
      fullName,
      bio,
      profileCompleted: true,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review your profile details');
      return;
    }

    setSaving(true);
    try {
      const res = await mobileAuthApi.updateProfile(parsed.data);
      onUserUpdated(res.user);
      setSavedMsg('Profile setup saved.');
    } catch (error) {
      setErrorMsg(error instanceof MobileApiError ? error.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await mobileAuthApi.logout().catch(() => null);
      await clearSessionToken();
      onSignedOut();
    } finally {
      setLoggingOut(false);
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
          <Pressable onPress={handleLogout} disabled={loggingOut} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>{loggingOut ? 'Signing out...' : 'Sign out'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>SecureStore Session Active</Text>
          </View>
          <Text style={styles.title}>Set up your Ping profile</Text>
          <Text style={styles.subtitle}>Signed in as @{user.username}</Text>

          <View style={styles.statusGrid}>
            <View style={styles.statusBox}>
              <Text style={styles.statusLabel}>Email · Verified</Text>
              <Text style={styles.statusValue}>{user.email}</Text>
            </View>
            <View style={styles.statusBox}>
              <Text style={styles.statusLabelWarning}>
                Phone · {user.isPhoneVerified ? 'Verified' : 'Unverified'}
              </Text>
              <Text style={styles.statusValue}>{user.phoneNumber}</Text>
            </View>
          </View>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {savedMsg ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{savedMsg}</Text>
            </View>
          ) : null}

          <MobileInput
            label="Display name"
            value={fullName}
            onChangeText={setFullName}
            editable={!saving}
          />

          <MobileInput
            label={`Bio (${bio.length}/${AUTH_CONSTANTS.BIO_MAX_LENGTH})`}
            multiline
            numberOfLines={3}
            maxLength={AUTH_CONSTANTS.BIO_MAX_LENGTH}
            placeholder="Tell people what you're building..."
            value={bio}
            onChangeText={setBio}
            style={styles.bioInput}
            editable={!saving}
          />

          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.submitBtn, saving && styles.disabled]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Save profile</Text>
            )}
          </Pressable>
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
  logoutBtn: {
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  logoutText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentMuted,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  title: { color: colors.textPrimary, fontSize: 22, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 14 },
  statusGrid: { gap: 10 },
  statusBox: {
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  statusLabel: { color: colors.success, fontSize: 11, fontWeight: '600' },
  statusLabelWarning: { color: colors.warning, fontSize: 11, fontWeight: '600' },
  statusValue: { color: colors.textPrimary, fontSize: 14, fontWeight: '500' },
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
  bioInput: { minHeight: 78, textAlignVertical: 'top' },
  submitBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
