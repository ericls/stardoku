import { Pressable, StyleSheet, Text } from 'react-native';
import { Theme } from './theme';

interface Props {
  label: string;
  onPress(): void;
  theme: Theme;
  disabled?: boolean;
  primary?: boolean;
  /** Red, for an action that destroys something. */
  danger?: boolean;
  /** Bigger, for a screen's main call to action. */
  large?: boolean;
  accessibilityHint?: string;
}

/** A text button with a 44pt minimum touch target. */
export function Button({ label, onPress, theme, disabled, primary, danger, large, accessibilityHint }: Props) {
  const fill = danger ? theme.conflict : primary ? theme.accent : null;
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
        large && styles.large,
        {
          backgroundColor: fill ?? theme.surface,
          borderColor: fill ?? theme.border,
          opacity: disabled ? 0.35 : pressed ? 0.65 : 1,
        },
      ]}
    >
      <Text style={[styles.label, large && styles.largeLabel, { color: danger ? '#FFFFFF' : primary ? theme.accentText : theme.text }]}>{label}</Text>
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
  large: { minHeight: 58, borderRadius: 18 },
  largeLabel: { fontSize: 19, fontWeight: '700' },
});
