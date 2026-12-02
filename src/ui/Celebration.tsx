import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SolveBonus } from '@/core/scoring';
import { SPARK } from './Challenge';
import { formatTime } from './format';
import { Nova } from './Nova';
import { Theme } from './theme';
import { useReduceMotion } from './useReduceMotion';

interface Props {
  timeMs: number;
  bestMs: number;
  newBest: boolean;
  theme: Theme;
  onNext(): void;
  /** Play the puzzle again; no Replay button without it (nova challenges are played once). */
  onReplay?(): void;
  nextLabel?: string;
  /** Points earned (story mode's current level): the card then leads with the score. */
  bonus?: SolveBonus;
  /** A nova challenge is waiting: offered under the buttons. */
  onNova?(): void;
}

/** When the card arrives, timed to the stars flying off the board (see StarFlight). */
const CARD_DELAY_MS = 550;
const COUNT_DELAY_MS = 950;
const COUNT_MS = 900;

/**
 * The results card. In story mode it leads with the score, counting up from the old total to the
 * new one, with the time below; otherwise it leads with the time.
 */
export function Celebration({
  timeMs,
  bestMs,
  newBest,
  theme,
  onNext,
  onReplay,
  nextLabel = 'Next level',
  bonus,
  onNova,
}: Props) {
  const [card] = useState(() => new Animated.Value(0));
  const reduceMotion = useReduceMotion();
  const score = useCountUp(bonus ? bonus.total - bonus.earned : 0, bonus?.total ?? 0, reduceMotion);

  useEffect(() => {
    if (reduceMotion === null) return;
    Animated.spring(card, { toValue: 1, delay: reduceMotion ? 0 : CARD_DELAY_MS, useNativeDriver: true, friction: 7 }).start();
  }, [card, reduceMotion]);

  const timeLine = `${formatTime(timeMs)} · ${newBest ? 'New best time' : `Best ${formatTime(bestMs)}`}`;

  return (
    <View style={styles.center} pointerEvents="box-none">
      <Animated.View
        accessibilityViewIsModal
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: card,
            transform: [{ scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
          },
        ]}
      >
        {bonus?.nova && <Nova size={44} theme={theme} />}
        <Text style={[styles.title, { color: theme.text }]}>{bonus?.nova ? 'Nova solved!' : 'Solved!'}</Text>
        {bonus ? (
          <>
            <View
              style={styles.scoreRow}
              accessible
              accessibilityLabel={`Score ${bonus.total}, up ${bonus.earned}. Time ${timeLine}.`}
            >
              <Text style={[styles.big, { color: theme.text }]}>{score}</Text>
              <Text style={[styles.unit, { color: theme.textMuted }]}>pts</Text>
            </View>
            <Text style={[styles.sub, { color: theme.textMuted }]}>{timeLine}</Text>
            <View
              style={[styles.bonus, { borderColor: theme.border }]}
              accessible
              accessibilityLabel={`${bonus.nova ? `A nova, worth ${bonus.sparks} sparks,` : `${bonus.sparks} sparks`} times ${bonus.multiplier}: plus ${bonus.earned} points. Next level times ${bonus.nextMultiplier}.`}
            >
              {bonus.nova ? (
                <View style={styles.novaLine}>
                  <Nova size={20} theme={theme} />
                  <Text style={[styles.earned, { color: theme.text }]}>
                    {bonus.sparks} × {bonus.multiplier} = +{bonus.earned}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.earned, { color: theme.text }]}>
                  <Text style={{ color: theme.star }}>{SPARK}</Text> {bonus.sparks} × {bonus.multiplier} = +{bonus.earned}
                </Text>
              )}
              <Text style={[styles.sub, { color: theme.textMuted }]}>next level ×{bonus.nextMultiplier}</Text>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.big, { color: theme.text }]}>{formatTime(timeMs)}</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              {newBest ? 'New best time' : `Best ${formatTime(bestMs)}`}
            </Text>
          </>
        )}
        <View style={styles.row}>
          {onReplay && (
            <Pressable
              accessibilityRole="button"
              onPress={onReplay}
              style={({ pressed }) => [styles.button, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Replay</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.accent, borderColor: theme.accent, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Text style={[styles.buttonText, { color: theme.accentText }]}>{nextLabel}</Text>
          </Pressable>
        </View>
        {onNova && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nova challenge"
            accessibilityHint="A bonus puzzle with one life, worth five sparks"
            onPress={onNova}
            style={({ pressed }) => [styles.novaOffer, { borderColor: theme.star, opacity: pressed ? 0.6 : 1 }]}
          >
            <Nova size={22} theme={theme} />
            <Text style={[styles.buttonText, { color: theme.text }]}>Nova challenge</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

/** Counts from `from` to `to` once the card is up (ease-out), or shows `to` at once with reduced motion. */
function useCountUp(from: number, to: number, reduceMotion: boolean | null): number {
  const [value, setValue] = useState(from);
  const animate = reduceMotion === false && from !== to;
  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    let startedAt = 0;
    const step = (now: number) => {
      startedAt ||= now;
      const t = Math.min(1, (now - startedAt) / COUNT_MS);
      setValue(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    const delay = setTimeout(() => {
      frame = requestAnimationFrame(step);
    }, COUNT_DELAY_MS);
    return () => {
      clearTimeout(delay);
      cancelAnimationFrame(frame);
    };
  }, [animate, from, to]);
  if (animate) return value;
  return reduceMotion === null ? from : to;
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  card: {
    minWidth: 240,
    paddingVertical: 24,
    paddingHorizontal: 24,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  title: { fontSize: 26, fontWeight: '700' },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  big: { fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 18, fontWeight: '600' },
  sub: { fontSize: 15, marginTop: 2, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 12, marginTop: 20 },
  bonus: { alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  earned: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  novaLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  novaOffer: {
    minHeight: 44,
    marginTop: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    alignSelf: 'stretch',
  },
  button: {
    minHeight: 44,
    minWidth: 110,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
