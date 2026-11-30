import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_SIZE, MIN_SIZE } from '@/core/generator';
import { loadProgress, nextLevel, practiceTrack, Progress } from '@/services/storage';
import { DifficultyPicker } from '@/ui/DifficultyPicker';
import { useSettings } from '@/ui/settings';
import { SettingsButton } from '@/ui/SettingsButton';
import { useTheme } from '@/ui/theme';

const SIZES = Array.from({ length: MAX_SIZE - MIN_SIZE + 1 }, (_, i) => MIN_SIZE + i);

/** Practice mode: endless generated puzzles, by difficulty and board size. */
export default function PracticeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [progress, setProgress] = useState<Progress>({});
  const { settings, update } = useSettings();
  const difficulty = settings.practiceDifficulty;

  useFocusEffect(
    useCallback(() => {
      loadProgress().then(setProgress);
    }, []),
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => <SettingsButton theme={theme} />,
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        style={{ backgroundColor: theme.background }}
      >
        <DifficultyPicker
          value={difficulty}
          onChange={(practiceDifficulty) => update({ practiceDifficulty })}
          theme={theme}
        />
        <View style={styles.grid}>
          {SIZES.map((size) => {
            const track = practiceTrack(difficulty, size);
            const solvedCount = Object.keys(progress[track] ?? {}).length;
            const level = nextLevel(progress, track);
            return (
              <Pressable
                key={size}
                accessibilityRole="button"
                accessibilityLabel={`${size} by ${size}, ${difficulty}, level ${level}`}
                onPress={() =>
                  router.push({
                    pathname: '/practice/[size]',
                    params: { size: String(size), difficulty, level: String(level) },
                  })
                }
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.size, { color: theme.text }]}>
                  {size}×{size}
                </Text>
                <Text style={[styles.meta, { color: theme.textMuted }]}>
                  Level {level}
                </Text>
                {solvedCount > 0 && (
                  <Text style={[styles.meta, { color: theme.textMuted }]}>{solvedCount} solved</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 96,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    justifyContent: 'center',
  },
  size: { fontSize: 28, fontWeight: '700' },
  meta: { fontSize: 14, marginTop: 2 },
});
