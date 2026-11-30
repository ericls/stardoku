import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DIFFICULTIES, Difficulty } from '@/core/difficulty';
import { Theme } from './theme';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

const DESCRIPTIONS: Record<Difficulty, string> = {
  easy: 'Every step follows from a single row, column or region.',
  medium: 'Spot cells where a star would leave a row, column or region empty.',
  hard: 'Reason about several rows, columns or regions at once.',
};

interface Props {
  value: Difficulty;
  onChange(value: Difficulty): void;
  theme: Theme;
}

/** Segmented control for practice difficulty, with a one-line description of the selected one. */
export function DifficultyPicker({ value, onChange, theme }: Props) {
  return (
    <View style={styles.wrap}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Difficulty"
        style={[styles.track, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        {DIFFICULTIES.map((d) => {
          const selected = d === value;
          return (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={DIFFICULTY_LABELS[d]}
              accessibilityHint={DESCRIPTIONS[d]}
              onPress={() => onChange(d)}
              style={({ pressed }) => [
                styles.segment,
                selected && { backgroundColor: theme.accent },
                { opacity: pressed && !selected ? 0.6 : 1 },
              ]}
            >
              <Text style={[styles.label, { color: selected ? theme.accentText : theme.text }]}>
                {DIFFICULTY_LABELS[d]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.description, { color: theme.textMuted }]}>{DESCRIPTIONS[value]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  track: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600' },
  description: { fontSize: 14, lineHeight: 19, textAlign: 'center' },
});
