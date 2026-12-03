import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadNovaStatus, loadPracticeGame, loadProgress, nextLevel, PracticeGame, STORY_TRACK } from '@/services/storage';
import { DIFFICULTY_LABELS } from '@/ui/DifficultyPicker';
import { STORY_LEVEL_COUNT } from '@/story/levels';
import { HeaderActions, useNavActions } from '@/ui/HeaderActions';
import { Theme, useTheme } from '@/ui/theme';

/** Home: pick a mode. */
export default function Home() {
  const theme = useTheme();
  const nav = useNavActions();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [storyNext, setStoryNext] = useState<number | null>(null);
  const [practice, setPractice] = useState<PracticeGame | null>(null);
  const [novaReady, setNovaReady] = useState(false);
  useFocusEffect(
    useCallback(() => {
      loadProgress().then((p) => setStoryNext(nextLevel(p, STORY_TRACK)));
      loadPracticeGame().then(setPractice);
      loadNovaStatus().then((n) => setNovaReady(!!n.game || n.offer !== null));
    }, []),
  );
  const storyDetail =
    storyNext === null || storyNext === 1
      ? `${STORY_LEVEL_COUNT} hand-picked levels, each a little harder.`
      : storyNext > STORY_LEVEL_COUNT
        ? 'Complete! Replay any level.'
        : `Level ${storyNext} of ${STORY_LEVEL_COUNT}`;
  return (
    <>
      <HeaderActions actions={[nav.settings]} theme={theme} />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        <Text style={[styles.lead, { color: theme.textMuted }]}>
          One star in every row, column and color region. Stars can’t touch, not even diagonally.
        </Text>
        <ModeCard
          theme={theme}
          title="Story"
          detail={storyDetail}
          badge={novaReady ? '✦ Nova ready' : undefined}
          badgeHighlight={novaReady}
          onPress={() => router.push('/story')}
        />
        <ModeCard
          theme={theme}
          title="Practice"
          detail={
            practice
              ? `Continue ${practice.size}×${practice.size} · ${DIFFICULTY_LABELS[practice.difficulty]}`
              : 'Pick a difficulty and a board size, play as long as you like.'
          }
          onPress={() => router.push('/practice')}
        />
      </ScrollView>
    </>
  );
}

function ModeCard({
  theme,
  title,
  detail,
  badge,
  badgeHighlight,
  onPress,
}: {
  theme: Theme;
  title: string;
  detail: string;
  badge?: string;
  /** Draw the badge in gold, for something waiting (a nova challenge). */
  badgeHighlight?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        {badge && (
          <View
            style={[
              styles.badge,
              badgeHighlight ? { borderColor: theme.starOutline, backgroundColor: theme.star } : { borderColor: theme.border },
            ]}
          >
            <Text style={[styles.badgeText, { color: badgeHighlight ? '#1D1B16' : theme.textMuted }]}>{badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.detail, { color: theme.textMuted }]}>{detail}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  lead: { fontSize: 16, lineHeight: 22 },
  card: { minHeight: 120, borderRadius: 20, borderWidth: 1, padding: 20, justifyContent: 'center', gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 28, fontWeight: '700' },
  badge: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  detail: { fontSize: 15, lineHeight: 21 },
});
