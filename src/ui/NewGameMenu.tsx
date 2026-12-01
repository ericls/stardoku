import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Difficulty } from '@/core/difficulty';
import { MAX_SIZE, MIN_SIZE } from '@/core/generator';
import { practiceKey, PracticeStats } from '@/services/storage';
import { Button } from './Button';
import { DifficultyPicker } from './DifficultyPicker';
import { formatTime } from './format';
import { Theme } from './theme';

const SIZES = Array.from({ length: MAX_SIZE - MIN_SIZE + 1 }, (_, i) => MIN_SIZE + i);

interface Props {
  theme: Theme;
  difficulty: Difficulty;
  size: number;
  stats: PracticeStats;
  onStart(difficulty: Difficulty, size: number): void;
  /** Shown when there's a game to go back to. */
  onCancel?(): void;
}

/** Practice's "New game" menu, like Minesweeper's: pick a difficulty and a board size, then start. */
export function NewGameMenu({ theme, difficulty: initialDifficulty, size: initialSize, stats, onStart, onCancel }: Props) {
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [size, setSize] = useState(initialSize);
  const record = stats[practiceKey(difficulty, size)];

  return (
    <ScrollView
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          New game
        </Text>

        <Text style={[styles.label, { color: theme.textMuted }]}>Difficulty</Text>
        <DifficultyPicker value={difficulty} onChange={setDifficulty} theme={theme} />

        <Text style={[styles.label, { color: theme.textMuted }]}>Board size</Text>
        <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel="Board size">
          {SIZES.map((s) => {
            const selected = s === size;
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${s} by ${s}`}
                onPress={() => setSize(s)}
                style={({ pressed }) => [
                  styles.size,
                  {
                    backgroundColor: selected ? theme.accent : theme.background,
                    borderColor: selected ? theme.accent : theme.border,
                    opacity: pressed && !selected ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[styles.sizeText, { color: selected ? theme.accentText : theme.text }]}>
                  {s}×{s}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.record, { color: theme.textMuted }]}>
          {record
            ? `Best ${formatTime(record.bestMs)} · ${record.wins} ${record.wins === 1 ? 'win' : 'wins'}`
            : 'Not solved yet at this size and difficulty'}
        </Text>

        <View style={styles.buttons}>
          {onCancel && <Button label="Cancel" theme={theme} onPress={onCancel} />}
          <Button label="Start" theme={theme} primary onPress={() => onStart(difficulty, size)} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 16, alignItems: 'center' },
  card: { width: '100%', maxWidth: 480, borderRadius: 20, borderWidth: 1, padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: {
    minWidth: 72,
    minHeight: 44,
    flexGrow: 1,
    flexBasis: '22%',
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeText: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  record: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4 },
});
