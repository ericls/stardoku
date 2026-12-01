import { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mark, SolvedPuzzle } from '@/core/board';
import { SavedGame } from '@/services/storage';
import { Board } from './Board';
import { Button } from './Button';
import { Celebration } from './Celebration';
import { formatTime } from './format';
import { boardLayout } from './layout';
import { useSettings } from './settings';
import { Theme } from './theme';
import { useGame } from './useGame';

interface GameProps {
  puzzle: SolvedPuzzle;
  /** Progress track the level belongs to (see practiceTrack). */
  track: string;
  level: number;
  saved: SavedGame | null;
  theme: Theme;
  /** Called from the win card's next button. */
  onNext(): void;
  /** Label for that button; "Next level" by default. */
  nextLabel?: string;
}

/**
 * The playing screen: timer, board, celebration and controls for one puzzle. Shared by practice
 * mode and (later) story mode; the route decides which puzzle and what "next" means.
 */
export function Game({ puzzle, track, level, saved, theme, onNext, nextLabel }: GameProps) {
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const game = useGame({ puzzle, track, level, saved, autoX: settings.autoX });
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const layout = area && boardLayout(puzzle.size, area.width, area.height);
  const solved = game.analysis.solved;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.status}>
        <Text style={[styles.timer, { color: theme.text }]} accessibilityLabel={`Time ${formatTime(game.elapsedMs)}`}>
          {formatTime(solved && game.result ? game.result.timeMs : game.elapsedMs)}
        </Text>
        <Text style={[styles.count, { color: theme.textMuted }]}>
          {game.analysis.starCount}/{puzzle.size} stars
        </Text>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.autoX }}
          accessibilityLabel="Auto-X"
          accessibilityHint="Automatically crosses out cells a new star rules out"
          onPress={() => update({ autoX: !settings.autoX })}
          hitSlop={8}
          style={({ pressed }) => [
            styles.chip,
            {
              borderColor: settings.autoX ? theme.accent : theme.border,
              backgroundColor: settings.autoX ? theme.accent : 'transparent',
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text style={[styles.chipText, { color: settings.autoX ? theme.accentText : theme.textMuted }]}>
            Auto-X {settings.autoX ? 'on' : 'off'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.boardArea} onLayout={onLayout}>
        {layout && (
          <View style={{ paddingHorizontal: layout.gutter }}>
            <Board
              puzzle={puzzle}
              marks={game.marks}
              analysis={game.analysis}
              cell={layout.cell}
              theme={theme}
              patterns={settings.patterns}
              disabled={solved}
              {...game.handlers}
            />
          </View>
        )}
        {solved && game.result && (
          <Celebration
            timeMs={game.result.timeMs}
            bestMs={game.result.bestMs}
            newBest={game.result.newBest}
            theme={theme}
            onReplay={game.replay}
            onNext={onNext}
            nextLabel={nextLabel}
          />
        )}
      </View>

      <Text style={[styles.hint, { color: theme.textMuted }]}>
        Tap: ✕ on/off · Hold: place star · Drag: paint or erase ✕
      </Text>
      <View style={[styles.controls, { paddingHorizontal: layout?.gutter ?? 16 }]}>
        <Button label="Undo" theme={theme} onPress={game.undo} disabled={!game.canUndo || solved} />
        <Button label="Redo" theme={theme} onPress={game.redo} disabled={!game.canRedo || solved} />
        <Button
          label="Clear"
          theme={theme}
          onPress={game.clear}
          disabled={solved || game.marks.every((m) => m === Mark.Empty)}
          accessibilityHint="Removes every mark. You can undo this."
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
  },
  timer: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 64 },
  count: { flex: 1, fontSize: 15 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '600' },
  boardArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center', fontSize: 13, paddingHorizontal: 16, paddingVertical: 10 },
  controls: { flexDirection: 'row', gap: 10 },
});
