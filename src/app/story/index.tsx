import { useFocusEffect, useRouter } from 'expo-router';
import { ComponentRef, useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_MULTIPLIER, NOVA_VALUE, SPARKS_PER_LEVEL, StoryScore } from '@/core/scoring';
import { NOVA_EVERY } from '@/core/storyPlan';
import { loadNovaStatus, loadProgress, loadStoryScore, nextLevel, NovaStatus, Progress, STORY_TRACK } from '@/services/storage';
import { isMilestone, STORY_LEVEL_COUNT } from '@/story/levels';
import { Button } from '@/ui/Button';
import { SPARK } from '@/ui/Challenge';
import { Nova, NovaButton } from '@/ui/Nova';
import { Theme, useTheme } from '@/ui/theme';

const COLUMNS = 5;
const GAP = 10;

/**
 * Story mode: one run of levels, unlocked in order. The levels are paced in chapters of 10
 * (see storyPlan), but players just see levels; every 10th is marked as a milestone. The screen
 * leads with Continue; solved levels (for replays) are shown on request, and levels the player
 * hasn't reached yet never are.
 */
export default function StoryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Width available to the level grid, measured (the window width can include a scrollbar).
  const [gridWidth, setGridWidth] = useState(0);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [score, setScore] = useState<StoryScore | null>(null);
  const [nova, setNova] = useState<NovaStatus | null>(null);
  // The level grid is tucked away; Continue is what most visits are for.
  const [showLevels, setShowLevels] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(false);

  useFocusEffect(
    useCallback(() => {
      Promise.all([loadProgress(), loadStoryScore(), loadNovaStatus()]).then(([p, s, n]) => {
        setProgress(p);
        setScore(s);
        setNova(n);
      });
    }, []),
  );

  if (!progress || !score || !nova) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  const next = Math.min(nextLevel(progress, STORY_TRACK), STORY_LEVEL_COUNT + 1);
  const finished = next > STORY_LEVEL_COUNT;
  const solved = progress[STORY_TRACK] ?? {};
  // Only levels the player has reached are shown: everything solved, plus the next one.
  const reached = Math.min(next, STORY_LEVEL_COUNT);
  // A waiting nova challenge leads the screen; the next level steps back to a plain button.
  const novaReady = !!nova.game || nova.offer !== null;
  const openNova = () => router.push('/story/nova');
  const tile = Math.floor((gridWidth - GAP * (COLUMNS - 1)) / COLUMNS);
  const open = (level: number) => router.push({ pathname: '/story/[level]', params: { level: String(level) } });

  const toggleLevels = () => {
    scrolled.current = false;
    setShowLevels((v) => !v);
  };

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        !showLevels && styles.contentCentered,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      {novaReady && <NovaCard status={nova} multiplier={score.multiplier} theme={theme} onPress={openNova} />}

      <View
        style={[styles.continue, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
      >
        <Text style={[styles.continueTitle, { color: theme.text }]}>
          {finished ? 'Story complete!' : `Level ${next}`}
        </Text>
        <Text style={[styles.continueDetail, { color: theme.textMuted }]}>
          {finished ? `All ${STORY_LEVEL_COUNT} levels solved` : `${next - 1} of ${STORY_LEVEL_COUNT} solved`}
        </Text>
        <View style={styles.scoreRow} accessible accessibilityLabel={`Score ${score.total}. Streak bonus times ${score.multiplier}.`}>
          <Text style={[styles.score, { color: theme.text }]}>Score {score.total}</Text>
          {!finished && (
            <View style={[styles.multiplier, { borderColor: theme.accent }]}>
              <Text style={[styles.multiplierText, { color: theme.accent }]}>×{score.multiplier}</Text>
            </View>
          )}
        </View>
        {/* The main call to action: straight into the next level (or, when done, pick one to replay). */}
        <View style={styles.cta}>
          {finished ? (
            <Button
              label={showLevels ? 'Hide levels' : 'Replay a level'}
              theme={theme}
              primary={!novaReady}
              large={!novaReady}
              onPress={toggleLevels}
            />
          ) : (
            <Button
              label={next === 1 ? 'Start' : novaReady ? `Continue to level ${next}` : 'Continue'}
              theme={theme}
              primary={!novaReady}
              large={!novaReady}
              onPress={() => open(next)}
            />
          )}
        </View>
        {!finished && (
          <Text style={[styles.rules, { color: theme.textMuted }]}>
            You have {SPARKS_PER_LEVEL} <Text style={{ color: theme.star }}>{SPARK}</Text> per level; a wrong star
            costs one. Each solve scores <Text style={{ color: theme.star }}>{SPARK}</Text> left × your streak bonus,
            which grows to ×{MAX_MULTIPLIER} and resets if you run out.
          </Text>
        )}
      </View>

      {!novaReady && <NovaCard status={nova} multiplier={score.multiplier} theme={theme} onPress={openNova} />}

      {/* Solved levels stay out of the way until asked for. */}
      {!finished && next > 1 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showLevels }}
          onPress={toggleLevels}
          hitSlop={8}
          style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.toggleText, { color: theme.accent }]}>
            {showLevels ? 'Hide levels' : 'Replay a solved level'}
          </Text>
        </Pressable>
      )}

      {showLevels && (
        <View
          style={[styles.grid, { width: gridWidth || undefined }]}
          onLayout={(e) => {
            // Opened scrolled so the next level is in view, with a couple of solved rows above it.
            const row = Math.floor((reached - 1) / COLUMNS);
            if (scrolled.current || tile <= 0 || row < 3) return;
            scrolled.current = true;
            scroll.current?.scrollTo({ y: e.nativeEvent.layout.y + (row - 2) * (tile + GAP), animated: false });
          }}
        >
          {tile > 0 &&
            Array.from({ length: reached }, (_, i) => i + 1).map((level) => (
              <LevelTile
                key={level}
                level={level}
                size={tile}
                theme={theme}
                solved={!!solved[level]}
                onPress={() => open(level)}
              />
            ))}
        </View>
      )}
      {showLevels && !finished && (
        <Text style={[styles.ahead, { color: theme.textMuted }]}>
          {STORY_LEVEL_COUNT - reached === 1 ? 'One more level ahead' : `${STORY_LEVEL_COUNT - reached} more levels ahead`}
        </Text>
      )}
    </ScrollView>
  );
}

/**
 * The nova challenge: one to continue or on offer, shown first with the screen's main button, or,
 * quietly, when the next one comes.
 */
function NovaCard({
  status,
  multiplier,
  theme,
  onPress,
}: {
  status: NovaStatus;
  multiplier: number;
  theme: Theme;
  onPress(): void;
}) {
  const ready = status.game || status.offer !== null;
  if (!ready) {
    if (status.nextAt === null) return null;
    return (
      <View style={styles.novaNext}>
        <Nova size={18} theme={theme} spent />
        <Text style={[styles.novaNextText, { color: theme.textMuted }]}>
          Every {NOVA_EVERY} levels, a nova challenge. Next: after level {status.nextAt}.
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.nova, { backgroundColor: theme.surface, borderColor: theme.star }]}>
      <Text style={[styles.novaTitle, { color: theme.text }]}>
        {status.game ? 'Nova challenge in progress' : 'Nova challenge ready!'}
      </Text>
      <Text style={[styles.novaDetail, { color: theme.textMuted }]}>
        One life, worth {NOVA_VALUE} <Text style={{ color: theme.star }}>{SPARK}</Text>. A wrong star loses it and your
        streak.
      </Text>
      <View style={styles.novaButton}>
        <NovaButton
          label={status.game ? 'Continue nova' : 'Play nova'}
          detail={`+${NOVA_VALUE * multiplier} at ×${multiplier}`}
          theme={theme}
          onPress={onPress}
        />
      </View>
    </View>
  );
}

function LevelTile({
  level,
  size,
  theme,
  solved,
  onPress,
}: {
  level: number;
  size: number;
  theme: Theme;
  solved: boolean;
  onPress(): void;
}) {
  const milestone = isMilestone(level);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Level ${level}${milestone ? ', milestone' : ''}, ${solved ? 'solved' : 'next to play'}`}
      style={({ pressed }) => [
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: milestone ? size / 2 : 14,
          backgroundColor: solved ? theme.accent : theme.surface,
          borderColor: theme.accent,
          borderWidth: solved ? 1 : 3,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.tileNumber, { color: solved ? theme.accentText : theme.text, fontSize: size > 56 ? 20 : 17 }]}>
        {level}
      </Text>
      {milestone && <Text style={[styles.tileStar, { color: solved ? theme.accentText : theme.star }]}>★</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: 16, gap: 20, alignItems: 'center' },
  contentCentered: { justifyContent: 'center' },
  continue: {
    maxWidth: 560,
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 4,
  },
  continueTitle: { fontSize: 30, fontWeight: '800', textAlign: 'center' },
  continueDetail: { fontSize: 15, textAlign: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 },
  score: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  multiplier: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  multiplierText: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rules: { fontSize: 13, lineHeight: 18, marginTop: 4, textAlign: 'center' },
  cta: { flexDirection: 'row', marginTop: 16, marginBottom: 8 },
  toggle: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  toggleText: { fontSize: 16, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { alignItems: 'center', justifyContent: 'center' },
  tileNumber: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  tileStar: { fontSize: 12, marginTop: -2 },
  ahead: { fontSize: 14, textAlign: 'center' },
  nova: { maxWidth: 560, width: '100%', borderRadius: 20, borderWidth: 1.5, padding: 20, gap: 4, alignItems: 'center' },
  novaTitle: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  novaDetail: { fontSize: 14, lineHeight: 19, textAlign: 'center' },
  novaButton: { alignSelf: 'stretch', marginTop: 14 },
  novaNext: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 560, paddingHorizontal: 8 },
  novaNextText: { fontSize: 13, flexShrink: 1 },
});
