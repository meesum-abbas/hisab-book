// Shared look: big text, big buttons, high contrast. Built for easy reading.
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const C = {
  primary: '#1B5E20',
  primaryLight: '#E8F5E9',
  income: '#1E7B34',
  incomeBg: '#E6F4EA',
  expense: '#C62828',
  expenseBg: '#FDECEA',
  bg: '#F3F5F3',
  card: '#FFFFFF',
  text: '#1A1A1A',
  muted: '#5F6B63',
  border: '#D5DDD7',
  warnBg: '#FFF4D6',
  warnText: '#6B4E00',
};

export function BigButton({ title, onPress, color = C.primary, textColor = '#fff', outline, style, disabled, small }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        outline ? { backgroundColor: '#fff', borderWidth: 2, borderColor: color } : { backgroundColor: color },
        pressed && { opacity: 0.75 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[styles.btnText, small && { fontSize: 17 }, { color: outline ? color : textColor }]}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style, onPress }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { backgroundColor: '#F0F4F1' }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Label({ children, optional }) {
  return (
    <Text style={styles.label}>
      {children}
      {optional ? <Text style={styles.optional}>  (optional)</Text> : null}
    </Text>
  );
}

export function Input(props) {
  return <TextInput placeholderTextColor="#8A958D" {...props} style={[styles.input, props.style]} />;
}

export const styles = StyleSheet.create({
  btn: {
    minHeight: 58,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSmall: { minHeight: 46, paddingHorizontal: 14 },
  btnText: { fontSize: 20, fontWeight: '700' },
  card: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  label: { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 6, marginTop: 16 },
  optional: { fontSize: 16, fontWeight: '400', color: C.muted },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 10,
    fontSize: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: C.text,
  },
});
