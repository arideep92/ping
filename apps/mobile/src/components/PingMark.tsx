import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function PingMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 38 : size === 'sm' ? 24 : 30;
  const dot = size === 'lg' ? 12 : size === 'sm' ? 8 : 10;
  const fontSize = size === 'lg' ? 24 : size === 'sm' ? 16 : 20;

  return (
    <View style={styles.row}>
      <View
        style={[styles.badge, { width: box, height: box, borderRadius: Math.round(box * 0.28) }]}
      >
        <View style={[styles.ring, { width: box * 0.68, height: box * 0.68, borderRadius: 99 }]} />
        <View style={[styles.dot, { width: dot, height: dot, borderRadius: 99 }]} />
      </View>
      <Text style={[styles.wordmark, { fontSize }]}>Ping</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    backgroundColor: '#111622',
    borderWidth: 1,
    borderColor: '#1F293D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(29, 155, 240, 0.35)',
  },
  dot: {
    backgroundColor: colors.accent,
  },
  wordmark: {
    color: colors.textPrimary,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
});
