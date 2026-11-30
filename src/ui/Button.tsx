import { Pressable, StyleSheet, Text } from 'react-native';
import { Theme } from './theme';

interface Props {
  label: string;
  onPress(): void;
  theme: Theme;
  disabled?: boolean;
  primary?: boolean;
  accessibilityHint?: string;
}

/** A text button with a 44pt minimum touch target. */
export function Button({ label, onPress, theme, disabled, primary, accessibilityHint }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? theme.accent : theme.surface,
          borderColor: primary ? theme.accent : theme.border,
          opacity: disabled ? 0.35 : pressed ? 0.65 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: primary ? theme.accentText : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  label: { fontSize: 16, fontWeight: '600' },
});
