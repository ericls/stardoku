import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SPARKS_PER_LEVEL } from '@/core/scoring';
import {
  applyStoryLoss,
  applyStorySolve,
  loadGame,
  loadNovaStatus,
  loadProgress,
  loadStoryScore,
  nextLevel,
  SavedGame,
  STORY_TRACK,
  storyStorage,
} from '@/services/storage';
import { Button } from '@/ui/Button';
import { Game } from '@/ui/Game';
import { HomeButton } from '@/ui/HomeButton';
import { Challenge } from '@/ui/useGame';
import { SettingsButton } from '@/ui/SettingsButton';
import { Theme, useTheme } from '@/ui/theme';
import { STORY_LEVEL_COUNT, storyLevel } from '@/story/levels';

/**
 * A story level: /story/12. Levels unlock in order. The current level (the first unsolved one) is
 * played with sparks and scored; replays of solved levels are relaxed and don't score.
 */
export default function StoryLevelScreen() {
  const params = useLocalSearchParams<{ level: string }>();
  const router = useRouter();
  const theme = useTheme();
  const level = Number.parseInt(Array.isArray(params.level) ? params.level[0] : (params.level ?? ''), 10);
  const puzzle = storyLevel(level);
  const [state, setState] = useState<
    | { level: number; status: 'loading' }
    | { level: number; status: 'locked' }
    | {
        level: number;
        status: 'ready';
        saved: SavedGame | null;
        current: boolean;
        multiplier: number;
        total: number;
        /** A nova challenge is waiting (set when this level's solve unlocks one), offered on the win card. */
        nova?: boolean;
      }
  >({ level, status: 'loading' });

  useEffect(() => {
    let alive = true;
    Promise.all([loadProgress(), loadGame(STORY_TRACK, level), loadStoryScore()]).then(([progress, saved, score]) => {
      if (!alive) return;
      const next = nextLevel(progress, STORY_TRACK);
      setState(
        level <= next
          ? { level, status: 'ready', saved, current: level === next, multiplier: score.multiplier, total: score.total }
          : { level, status: 'locked' },
      );
    });
    return () => {
      alive = false;
    };
  }, [level]);

  const storage = useMemo(() => storyStorage(level), [level]);
  const current = state.status === 'ready' && state.current;
  const multiplier = state.status === 'ready' ? state.multiplier : 1;
  const challenge = useMemo<(Challenge & { multiplier: number }) | undefined>(
    () =>
      current
        ? {
            sparks: SPARKS_PER_LEVEL,
            multiplier,
            onSolve: async (sparksLeft) => {
              const bonus = await applyStorySolve(sparksLeft);
              const status = await loadNovaStatus(level);
              const nova = !!status.game || status.offer !== null;
              // Solved: from now on (e.g. Replay) this level is a relaxed replay that doesn't score.
              setState((s) =>
                s.status === 'ready'
                  ? { ...s, current: false, multiplier: bonus.nextMultiplier, total: bonus.total, nova }
                  : s,
              );
              return bonus;
            },
            onLose: () => {
              applyStoryLoss();
              setState((s) => (s.status === 'ready' ? { ...s, multiplier: 1 } : s));
            },
            // Restarting gives up the attempt: same as a loss.
            onRestart: () => {
              applyStoryLoss();
              setState((s) => (s.status === 'ready' ? { ...s, multiplier: 1 } : s));
            },
          }
        : undefined,
    [current, multiplier, level],
  );

  const title = puzzle ? `Level ${level}` : 'Story';
  const header = (
    <Stack.Screen
      options={{
        title,
        headerRight: () => (
          <View style={styles.headerButtons}>
            <HomeButton theme={theme} />
            <SettingsButton theme={theme} />
          </View>
        ),
      }}
    />
  );

  if (!puzzle) {
    return (
      <>
        {header}
        <Message theme={theme} text="This level doesn’t exist." onBack={() => router.replace('/story')} />
      </>
    );
  }
  if (state.level !== level || state.status === 'loading') {
    return (
      <>
        {header}
        <View style={[styles.center, { backgroundColor: theme.background }]}>
          <ActivityIndicator color={theme.textMuted} />
        </View>
      </>
    );
  }
  if (state.status === 'locked') {
    return (
      <>
        {header}
        <Message theme={theme} text="Solve the levels before this one to unlock it." onBack={() => router.replace('/story')} />
      </>
    );
  }
  const last = level >= STORY_LEVEL_COUNT;
  return (
    <>
      {header}
      <Game
        key={level}
        puzzle={puzzle}
        storage={storage}
        saved={state.saved}
        theme={theme}
        nextLabel={last ? 'Finish' : 'Next level'}
        challenge={challenge}
        scoreTotal={state.total}
        // Replays of solved levels come with their own items; the current level uses the saved ones.
        ownItems={!current}
        onExit={() => router.replace('/story')}
        onNext={() => (last ? router.replace('/story') : router.setParams({ level: String(level + 1) }))}
        onNova={state.nova ? () => router.replace('/story/nova') : undefined}
      />
    </>
  );
}

function Message({ theme, text, onBack }: { theme: Theme; text: string; onBack(): void }) {
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Text style={[styles.message, { color: theme.text }]}>{text}</Text>
      <View style={styles.button}>
        <Button label="Back to story" theme={theme} onPress={onBack} primary />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 },
  message: { fontSize: 17, textAlign: 'center' },
  button: { flexDirection: 'row', minWidth: 200 },
});
