import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { createRng } from '@/core/rng';
import { SolveBonus } from '@/core/scoring';
import { SPARK } from './Challenge';
import { formatTime } from './format';
import { REGION_COLORS, Theme } from './theme';

interface Props {
  timeMs: number;
  bestMs: number;
  newBest: boolean;
  theme: Theme;
  onNext(): void;
  onReplay(): void;
  nextLabel?: string;
  /** Points earned (story mode's current level). */
  bonus?: SolveBonus;
}

const PIECES = 36;

/** A burst of stars plus a results card. The burst is skipped when the OS asks for reduced motion. */
export function Celebration({ timeMs, bestMs, newBest, theme, onNext, onReplay, nextLabel = 'Next level', bonus }: Props) {
  const [burst] = useState(() => new Animated.Value(0));
  const [card] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  const pieces = useMemo(() => {
    const rng = createRng(Math.floor(timeMs));
    return Array.from({ length: PIECES }, (_, i) => {
      const angle = (i / PIECES) * Math.PI * 2 + rng() * 0.4;
      const distance = 110 + rng() * 120;
      return {
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        fall: 120 + rng() * 140,
        spin: (rng() - 0.5) * 900,
        // Every other star gold, the rest in the board's region colors.
        color: i % 2 === 0 ? theme.star : REGION_COLORS[(i >> 1) % REGION_COLORS.length],
        size: 12 + rng() * 14,
      };
    });
  }, [timeMs, theme.star]);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      setReduceMotion(reduce);
      Animated.parallel([
        Animated.timing(burst, {
          toValue: reduce ? 0 : 1,
          duration: 1400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(card, { toValue: 1, delay: reduce ? 0 : 250, useNativeDriver: true, friction: 7 }),
      ]).start();
    });
    return () => {
      alive = false;
    };
  }, [burst, card]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {!reduceMotion && (
        <View
          style={styles.center}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {pieces.map((p, i) => (
            <Animated.Text
              key={i}
              style={{
                position: 'absolute',
                fontSize: p.size,
                lineHeight: p.size * 1.2,
                color: p.color,
                opacity: burst.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
                transform: [
                  { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
                  {
                    // Out along the burst direction, then pulled down as if by gravity.
                    translateY: burst.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0, p.dy * 0.8, p.dy + p.fall],
                    }),
                  },
                  { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
                ],
              }}
            >
              ★
            </Animated.Text>
          ))}
        </View>
      )}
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
          <Text style={[styles.title, { color: theme.text }]}>Solved!</Text>
          <Text style={[styles.time, { color: theme.text }]}>{formatTime(timeMs)}</Text>
          <Text style={[styles.best, { color: theme.textMuted }]}>
            {newBest ? 'New best time' : `Best ${formatTime(bestMs)}`}
          </Text>
          {bonus && (
            <View
              style={[styles.bonus, { borderColor: theme.border }]}
              accessible
              accessibilityLabel={`${bonus.sparks} sparks times ${bonus.multiplier}: plus ${bonus.earned} points. Score ${bonus.total}. Next level times ${bonus.nextMultiplier}.`}
            >
              <Text style={[styles.earned, { color: theme.text }]}>
                <Text style={{ color: theme.star }}>{SPARK}</Text> {bonus.sparks} × {bonus.multiplier} = +{bonus.earned}
              </Text>
              <Text style={[styles.best, { color: theme.textMuted }]}>
                Score {bonus.total} · next level ×{bonus.nextMultiplier}
              </Text>
            </View>
          )}
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={onReplay}
              style={({ pressed }) => [styles.button, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Replay</Text>
            </Pressable>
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
        </Animated.View>
      </View>
    </View>
  );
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
  time: { fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 4 },
  best: { fontSize: 15, marginTop: 2 },
  row: { flexDirection: 'row', gap: 12, marginTop: 20 },
  bonus: { alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  earned: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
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
