import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors } from '../theme';

interface MobileInputProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  prefix?: string;
  allowPasswordToggle?: boolean;
}

export function MobileInput({
  label,
  error,
  hint,
  prefix,
  allowPasswordToggle = false,
  secureTextEntry,
  style,
  ...props
}: MobileInputProps) {
  const [hidden, setHidden] = useState(Boolean(allowPasswordToggle || secureTextEntry));
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputBox,
          focused && styles.inputBoxFocused,
          Boolean(error) && styles.inputBoxError,
        ]}
      >
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor="#556075"
          secureTextEntry={allowPasswordToggle ? hidden : secureTextEntry}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, style]}
          {...props}
        />
        {allowPasswordToggle ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            style={styles.toggleBtn}
          >
            <Text style={styles.toggleText}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  inputBoxFocused: {
    borderColor: colors.accent,
  },
  inputBoxError: {
    borderColor: colors.error,
  },
  prefix: {
    color: colors.textMuted,
    fontSize: 15,
    marginRight: 4,
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    paddingVertical: 10,
  },
  toggleBtn: {
    paddingLeft: 10,
    paddingVertical: 6,
  },
  toggleText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
  },
  hintText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
