import { Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Difficulty } from '@/core/difficulty';
import { generatePuzzle } from '@/core/generator';
import { EMPTY_STATS } from '@/core/stats';
import {
  loadPracticeGame,
  loadPracticeStats,
  PracticeGame,
  practiceStorage,
  PracticeStats,
  savePracticeGame,
} from '@/services/storage';
import { DIFFICULTY_LABELS } from '@/ui/DifficultyPicker';
import { Game } from '@/ui/Game';
import { NewGameMenu } from '@/ui/NewGameMenu';
import { useSettings } from '@/ui/settings';
import { SettingsButton } from '@/ui/SettingsButton';
import { Theme, useTheme } from '@/ui/theme';

type Screen =
  | { kind: 'loading' }
  /** No game in progress: the New game menu is the whole screen. */
  | { kind: 'empty' }
  | { kind: 'generating' }
  /** `fresh`: just started, so there's no saved progress to restore. */
  | { kind: 'playing'; game: PracticeGame; fresh: boolean };

/**
 * Practice: one ongoing game, like Minesweeper. Opening it continues the game in progress (or
 * shows the New game menu if there isn't one); "New" picks a difficulty and size and deals a
 * fresh random puzzle.
 */
export default function PracticeScreen() {
  const theme = useTheme();
  const { settings, update } = useSettings();
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [menuOpen, setMenuOpen] = useState(false);
  const [stats, setStats] = useState<PracticeStats>({});

  useEffect(() => {
    let alive = true;
    Promise.all([loadPracticeGame(), loadPracticeStats()]).then(([game, s]) => {
      if (!alive) return;
      setStats(s);
      if (game) setScreen({ kind: 'playing', game, fresh: false });
      else {
        setScreen({ kind: 'empty' });
        setMenuOpen(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const start = useCallback(
    (difficulty: Difficulty, size: number) => {
      update({ practiceDifficulty: difficulty, practiceSize: size });
      setMenuOpen(false);
      setScreen({ kind: 'generating' });
      // Yield a frame so the spinner paints before generation runs on the JS thread.
      setTimeout(() => {
        const seed = Math.floor(Math.random() * 2 ** 32);
        const puzzle = generatePuzzle(size, seed, difficulty);
        const game: PracticeGame = {
          difficulty,
          size,
          seed,
          solution: [...puzzle.solution],
          regions: [...puzzle.regions],
          marks: new Array(size * size).fill(0),
          elapsedMs: 0,
          stats: EMPTY_STATS,
        };
        // Save straight away, so this is the game "Continue" returns to even before a move.
        savePracticeGame(game);
        setScreen({ kind: 'playing', game, fresh: true });
      }, 16);
    },
    [update],
  );

  const openMenu = useCallback(() => {
    loadPracticeStats().then(setStats);
    setMenuOpen(true);
  }, []);

  const game = screen.kind === 'playing' ? screen.game : null;
  const storage = useMemo(() => (game ? practiceStorage(game) : null), [game]);
  const title = game ? `${game.size}×${game.size} · ${DIFFICULTY_LABELS[game.difficulty]}` : 'Practice';

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={styles.headerButtons}>
              {game && !menuOpen && <HeaderLink label="New" theme={theme} onPress={openMenu} />}
              <SettingsButton theme={theme} />
            </View>
          ),
        }}
      />
      <View style={[styles.screen, { backgroundColor: theme.background }]}>
        {game && storage ? (
          <Game
            key={game.seed}
            puzzle={game}
            storage={storage}
            saved={screen.kind === 'playing' && !screen.fresh ? game : null}
            theme={theme}
            nextLabel="New game"
            onNext={() => start(game.difficulty, game.size)}
            ownItems
          />
        ) : (
          <View style={styles.center}>{!menuOpen && <ActivityIndicator color={theme.textMuted} />}</View>
        )}
        {menuOpen && (
          <NewGameMenu
            theme={theme}
            difficulty={game?.difficulty ?? settings.practiceDifficulty}
            size={game?.size ?? settings.practiceSize}
            stats={stats}
            onStart={start}
            onCancel={game ? () => setMenuOpen(false) : undefined}
          />
        )}
      </View>
    </>
  );
}

function HeaderLink({ label, theme, onPress }: { label: string; theme: Theme; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} game`} hitSlop={12} onPress={onPress} style={styles.headerLink}>
      <Text style={[styles.headerLinkText, { color: theme.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  headerLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  headerLinkText: { fontSize: 17, fontWeight: '600' },
});
