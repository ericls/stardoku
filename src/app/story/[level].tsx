import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { loadGame, loadProgress, nextLevel, SavedGame, STORY_TRACK } from '@/services/storage';
import { Button } from '@/ui/Button';
import { Game } from '@/ui/Game';
import { SettingsButton } from '@/ui/SettingsButton';
import { Theme, useTheme } from '@/ui/theme';
import { STORY_LEVEL_COUNT, storyLevel } from '@/story/levels';

/** A story level: /story/12. Levels unlock in order. */
export default function StoryLevelScreen() {
  const params = useLocalSearchParams<{ level: string }>();
  const router = useRouter();
  const theme = useTheme();
  const level = Number.parseInt(Array.isArray(params.level) ? params.level[0] : (params.level ?? ''), 10);
  const puzzle = storyLevel(level);
  const [state, setState] = useState<
    { level: number; status: 'loading' } | { level: number; status: 'locked' } | { level: number; status: 'ready'; saved: SavedGame | null }
  >({ level, status: 'loading' });

  useEffect(() => {
    let alive = true;
    Promise.all([loadProgress(), loadGame(STORY_TRACK, level)]).then(([progress, saved]) => {
      if (!alive) return;
      const unlocked = level <= nextLevel(progress, STORY_TRACK);
      setState(unlocked ? { level, status: 'ready', saved } : { level, status: 'locked' });
    });
    return () => {
      alive = false;
    };
  }, [level]);

  const title = puzzle ? `Level ${level}` : 'Story';
  const header = <Stack.Screen options={{ title, headerRight: () => <SettingsButton theme={theme} /> }} />;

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
        track={STORY_TRACK}
        level={level}
        saved={state.saved}
        theme={theme}
        nextLabel={last ? 'Finish' : 'Next level'}
        onNext={() => (last ? router.replace('/story') : router.setParams({ level: String(level + 1) }))}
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 },
  message: { fontSize: 17, textAlign: 'center' },
  button: { flexDirection: 'row', minWidth: 200 },
});
