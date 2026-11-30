import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { isDifficulty } from '@/core/difficulty';
import { GeneratedPuzzle, MAX_SIZE, MIN_SIZE } from '@/core/generator';
import { puzzleForLevel } from '@/core/levels';
import { loadGame, practiceTrack, SavedGame } from '@/services/storage';
import { DIFFICULTY_LABELS } from '@/ui/DifficultyPicker';
import { Game } from '@/ui/Game';
import { SettingsButton } from '@/ui/SettingsButton';
import { useTheme } from '@/ui/theme';

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseIntParam(value: string | string[] | undefined, fallback: number): number {
  const n = Number.parseInt(first(value) ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

/** A practice level: /practice/8?difficulty=hard&level=3 */
export default function PracticeLevelScreen() {
  const params = useLocalSearchParams<{ size: string; level?: string; difficulty?: string }>();
  const router = useRouter();
  const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, parseIntParam(params.size, 8)));
  const level = Math.max(1, parseIntParam(params.level, 1));
  const rawDifficulty = first(params.difficulty);
  const difficulty = isDifficulty(rawDifficulty) ? rawDifficulty : 'easy';
  const track = practiceTrack(difficulty, size);
  const theme = useTheme();
  const key = `${track}:${level}`;
  const [loaded, setLoaded] = useState<{ key: string; puzzle: GeneratedPuzzle; saved: SavedGame | null } | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    loadGame(track, level).then((saved) => {
      // Yield a frame so the loading state paints before generation runs on the JS thread.
      setTimeout(() => {
        if (!alive) return;
        setLoaded({ key, puzzle: puzzleForLevel(difficulty, size, level), saved });
      }, 16);
    });
    return () => {
      alive = false;
    };
  }, [difficulty, size, level, track, key]);

  return (
    <>
      <Stack.Screen
        options={{
          title: `${size}×${size} ${DIFFICULTY_LABELS[difficulty]} · Level ${level}`,
          headerRight: () => <SettingsButton theme={theme} />,
        }}
      />
      {loaded && loaded.key === key ? (
        <Game
          key={key}
          puzzle={loaded.puzzle}
          track={track}
          level={level}
          saved={loaded.saved}
          theme={theme}
          onNext={() => router.setParams({ level: String(level + 1) })}
        />
      ) : (
        <View style={[styles.loading, { backgroundColor: theme.background }]}>
          <ActivityIndicator color={theme.textMuted} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
