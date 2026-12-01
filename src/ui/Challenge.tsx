import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { Theme } from './theme';

export const SPARK = '✦';

/**
 * Sparks left in the current story level, plus the streak multiplier the next solve will get.
 * Gives a little shake when a spark is lost.
 */
export function SparksMeter({ left, max, multiplier, theme }: { left: number; max: number; multiplier: number; theme: Theme }) {
  const [shake] = useState(() => new Animated.Value(0));
  const previous = useRef(left);
  useEffect(() => {
    if (left < previous.current) {
      shake.setValue(0);
      Animated.sequence(
        [1, -1, 0.6, -0.6, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 60, useNativeDriver: true })),
      ).start();
    }
    previous.current = left;
  }, [left, shake]);

  return (
    <View
      style={styles.meter}
      accessible
      accessibilityLabel={`${left} of ${max} sparks left. Score multiplier times ${multiplier}.`}
    >
      <Animated.View
        style={[styles.sparks, { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }]}
      >
        {Array.from({ length: max }, (_, i) => (
          <Text key={i} style={[styles.spark, { color: i < left ? theme.star : theme.border }]}>
            {SPARK}
          </Text>
        ))}
      </Animated.View>
      <View style={[styles.multiplier, { borderColor: theme.accent }]}>
        <Text style={[styles.multiplierText, { color: theme.accent }]}>×{multiplier}</Text>
      </View>
    </View>
  );
}

/** Shown over the board when the last spark is gone. */
export function OutOfSparks({ theme, onRetry, onExit }: { theme: Theme; onRetry(): void; onExit?(): void }) {
  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View
        accessibilityViewIsModal
        accessibilityLiveRegion="polite"
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Text style={[styles.title, { color: theme.text }]}>Out of sparks</Text>
        <Text style={[styles.detail, { color: theme.textMuted }]}>
          Three wrong stars. Your streak bonus is back to ×1, but you can try again right away.
        </Text>
        <View style={styles.row}>
          {onExit && <Button label="Levels" theme={theme} onPress={onExit} />}
          <Button label="Try again" theme={theme} primary onPress={onRetry} />
        </View>
      </View>
    </View>
  );
}

/**
 * Asks before restarting mid-game. In a challenge (`multiplier` given) that gives up the streak
 * bonus; otherwise it just wipes the marks and the clock.
 */
export function ConfirmRestart({
  theme,
  multiplier,
  onCancel,
  onConfirm,
}: {
  theme: Theme;
  multiplier?: number;
  onCancel(): void;
  onConfirm(): void;
}) {
  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View accessibilityViewIsModal style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>{multiplier !== undefined ? 'Restart level?' : 'Restart puzzle?'}</Text>
        <Text style={[styles.detail, { color: theme.textMuted }]}>
          {multiplier === undefined
            ? 'Your marks and the clock start over. You can’t undo this.'
            : multiplier > 1
              ? `You’ll start over with fresh sparks and a clear board, but your streak bonus drops from ×${multiplier} to ×1.`
              : 'You’ll start over with fresh sparks and a clear board.'}
        </Text>
        <View style={styles.row}>
          <Button label="Keep playing" theme={theme} onPress={onCancel} />
          <Button label="Restart" theme={theme} primary onPress={onConfirm} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sparks: { flexDirection: 'row', gap: 2 },
  spark: { fontSize: 22, lineHeight: 26 },
  multiplier: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  multiplierText: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    maxWidth: 340,
    padding: 24,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  title: { fontSize: 24, fontWeight: '700' },
  detail: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12, marginTop: 12, alignSelf: 'stretch' },
});
