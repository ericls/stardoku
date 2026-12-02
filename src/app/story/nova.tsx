import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { generatePuzzle } from '@/core/generator';
import { NOVA_VALUE } from '@/core/scoring';
import { EMPTY_STATS } from '@/core/stats';
import { novaSpec } from '@/core/storyPlan';
import {
  applyNovaLoss,
  applyStorySolve,
  loadNovaStatus,
  loadStoryScore,
  NovaGame,
  novaStorage,
  startNovaGame,
} from '@/services/storage';
import { Button } from '@/ui/Button';
import { SPARK } from '@/ui/Challenge';
import { DIFFICULTY_LABELS } from '@/ui/DifficultyPicker';
import { Game } from '@/ui/Game';
import { HomeButton } from '@/ui/HomeButton';
import { Nova, NovaButton } from '@/ui/Nova';
import { SettingsButton } from '@/ui/SettingsButton';
import { Challenge } from '@/ui/useGame';
import { useTheme } from '@/ui/theme';

type Screen =
  | { kind: 'loading' }
  /** Nothing on offer; `nextAt` is the level that brings the next one. */
  | { kind: 'none'; nextAt: number | null }
  /** A nova challenge is on offer: the player decides whether to take it up. */
  | { kind: 'offer'; slot: number }
  | { kind: 'generating' }
  /** `fresh`: just dealt, so there's no saved progress to restore. */
  | { kind: 'playing'; game: NovaGame; fresh: boolean };

/**
 * A nova challenge (/story/nova): an optional, randomly dealt bonus puzzle offered every few story
 * levels, played with one life, the nova. Solving it scores a nova's worth of sparks × the streak
 * bonus; one wrong star (or giving up) loses it and the streak. Each offer is played once: taking it
 * up deals the puzzle and uses the offer, and leaving keeps the game to continue later.
 */
export default function NovaScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [score, setScore] = useState({ multiplier: 1, total: 0 });

  useEffect(() => {
    let alive = true;
    Promise.all([loadNovaStatus(), loadStoryScore()]).then(([status, s]) => {
      if (!alive) return;
      setScore({ multiplier: s.multiplier, total: s.total });
      if (status.game) setScreen({ kind: 'playing', game: status.game, fresh: false });
      else if (status.offer !== null) setScreen({ kind: 'offer', slot: status.offer });
      else setScreen({ kind: 'none', nextAt: status.nextAt });
    });
    return () => {
      alive = false;
    };
  }, []);

  const start = useCallback((slot: number) => {
    setScreen({ kind: 'generating' });
    // Yield a frame so the spinner paints before generation runs on the JS thread.
    setTimeout(() => {
      const { size, difficulty } = novaSpec(slot);
      const seed = Math.floor(Math.random() * 2 ** 32);
      const puzzle = generatePuzzle(size, seed, difficulty);
      const game: NovaGame = {
        slot,
        difficulty,
        size,
        seed,
        solution: [...puzzle.solution],
        regions: [...puzzle.regions],
        marks: new Array(size * size).fill(0),
        elapsedMs: 0,
        stats: EMPTY_STATS,
      };
      // Saved and marked as taken straight away: leaving now still finds this game, not a new deal.
      startNovaGame(game);
      setScreen({ kind: 'playing', game, fresh: true });
    }, 16);
  }, []);

  const game = screen.kind === 'playing' ? screen.game : null;
  const storage = useMemo(() => (game ? novaStorage(game) : null), [game]);
  const multiplier = score.multiplier;
  const challenge = useMemo<Challenge & { multiplier: number }>(
    () => ({
      sparks: 1,
      nova: true,
      multiplier,
      onSolve: async () => {
        const bonus = await applyStorySolve(NOVA_VALUE, true);
        setScore({ multiplier: bonus.nextMultiplier, total: bonus.total });
        return bonus;
      },
      onLose: () => {
        applyNovaLoss();
        setScore((s) => ({ ...s, multiplier: 1 }));
      },
      // Not offered (a nova is given up instead), but a restart would give up the attempt too.
      onRestart: () => {
        applyNovaLoss();
        setScore((s) => ({ ...s, multiplier: 1 }));
      },
    }),
    [multiplier],
  );

  const back = () => router.replace('/story');
  const header = (
    <Stack.Screen
      options={{
        title: 'Nova challenge',
        headerRight: () => (
          <View style={styles.headerButtons}>
            <HomeButton theme={theme} />
            <SettingsButton theme={theme} />
          </View>
        ),
      }}
    />
  );

  if (game && storage) {
    return (
      <>
        {header}
        <Game
          key={game.seed}
          puzzle={game}
          storage={storage}
          saved={screen.kind === 'playing' && !screen.fresh ? game : null}
          theme={theme}
          nextLabel="Back to story"
          challenge={challenge}
          scoreTotal={score.total}
          onExit={back}
          onNext={back}
        />
      </>
    );
  }

  if (screen.kind === 'offer') {
    const { size, difficulty } = novaSpec(screen.slot);
    return (
      <>
        {header}
        <View style={[styles.center, { backgroundColor: theme.background }]}>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Nova size={64} theme={theme} />
            <Text style={[styles.title, { color: theme.text }]}>Nova challenge</Text>
            <Text style={[styles.detail, { color: theme.text }]}>
              A {size}×{size} {DIFFICULTY_LABELS[difficulty].toLowerCase()} puzzle with a single life: the nova.
            </Text>
            <Text style={[styles.detail, { color: theme.textMuted }]}>
              Solve it without a wrong star and the nova counts as {NOVA_VALUE}{' '}
              <Text style={{ color: theme.star }}>{SPARK}</Text>: +{NOVA_VALUE * multiplier} at your ×{multiplier} streak
              bonus. One wrong star ends it and resets your streak bonus. You get one try; it stays on offer until the
              next one comes along.
            </Text>
            <View style={styles.actions}>
              <NovaButton label="Start nova" theme={theme} onPress={() => start(screen.slot)} />
              <View style={styles.row}>
                <Button label="Not now" theme={theme} onPress={back} />
              </View>
            </View>
          </View>
        </View>
      </>
    );
  }

  if (screen.kind === 'none') {
    return (
      <>
        {header}
        <View style={[styles.center, { backgroundColor: theme.background }]}>
          <Nova size={48} theme={theme} spent />
          <Text style={[styles.detail, { color: theme.text }]}>
            {screen.nextAt === null
              ? 'No more nova challenges: you’ve had them all.'
              : `No nova challenge right now. The next one comes when you solve level ${screen.nextAt}.`}
          </Text>
          <View style={styles.row}>
            <Button label="Back to story" theme={theme} primary onPress={back} />
          </View>
        </View>
      </>
    );
  }

  return (
    <>
      {header}
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textMuted} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 20 },
  card: {
    maxWidth: 400,
    width: '100%',
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
  },
  title: { fontSize: 26, fontWeight: '800' },
  detail: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12, marginTop: 8, alignSelf: 'stretch', minWidth: 240 },
  actions: { alignSelf: 'stretch', gap: 4, marginTop: 8 },
});
