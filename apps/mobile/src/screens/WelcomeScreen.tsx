import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PingMark } from '../components/PingMark';
import { colors } from '../theme';

interface WelcomeScreenProps {
  onCreateAccount: () => void;
  onSignIn: () => void;
}

export function WelcomeScreen({ onCreateAccount, onSignIn }: WelcomeScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <PingMark size="lg" />
        <View style={styles.badge}>
          <View style={styles.badgeDot} />
          <Text style={styles.badgeText}>Android MVP</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <Text style={styles.title}>Conversations, communities, and private messages.</Text>
        <Text style={styles.subtitle}>
          Create your handle, verify your email with a 6-digit code, and connect to the same Ping
          platform across web and Android.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Security foundations</Text>
        <Text style={styles.cardItem}>• Argon2id password hashing</Text>
        <Text style={styles.cardItem}>• Single-use 5-minute Email OTP verification</Text>
        <Text style={styles.cardItem}>• Hardware-backed SecureStore session tokens</Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onCreateAccount}
          accessibilityRole="button"
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.primaryBtnText}>Create account</Text>
        </Pressable>

        <Pressable
          onPress={onSignIn}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryBtnText}>Sign in</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 32,
    justifyContent: 'space-between',
    backgroundColor: colors.bgCanvas,
    gap: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: colors.accent,
  },
  badgeText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  hero: {
    gap: 14,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  cardTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  cardItem: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  actions: {
    gap: 12,
  },
  primaryBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});
