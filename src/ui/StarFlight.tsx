import { Canvas, CornerPathEffect, Path } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { createRng } from '@/core/rng';
import { buildStarPath } from './boardPaths';
import { SPARK } from './Challenge';
import { Theme } from './theme';

const DURATION_MS = 1000;
const STAGGER_MS = 85;
const SPARKLES_PER_STAR = 3;

interface Props {
  /** Top-left corner of each star's cell, in this overlay's coordinates, in launch order. */
  stars: { x: number; y: number }[];
  cell: number;
  theme: Theme;
}

/**
 * The win animation: the board's stars lift off one after another, swell, spin, shed a few
 * sparkles, and fly up off the top, fading out. Drawn over the board (whose own stars are hidden
 * meanwhile), so it reads as the real stars leaving.
 */
export function StarFlight({ stars, cell, theme }: Props) {
  const path = useMemo(() => buildStarPath(cell), [cell]);
  const [progress] = useState(() => stars.map(() => new Animated.Value(0)));
  // Per-star variety: sideways drift, spin and sparkle directions, stable for a given board.
  const flights = useMemo(() => {
    const rng = createRng(stars.length * 7919 + Math.round(cell));
    return stars.map(({ x, y }) => ({
      x,
      y,
      drift: (rng() - 0.5) * cell * 1.6,
      spin: (rng() < 0.5 ? -1 : 1) * (180 + rng() * 200),
      sparkles: Array.from({ length: SPARKLES_PER_STAR }, () => {
        const angle = Math.PI * (0.15 + rng() * 0.7);
        const dist = cell * (0.55 + rng() * 0.5);
        return { dx: Math.cos(angle) * dist * (rng() < 0.5 ? -1 : 1), dy: Math.sin(angle) * dist * 0.6 };
      }),
    }));
  }, [stars, cell]);

  useEffect(() => {
    Animated.stagger(
      STAGGER_MS,
      progress.map((p) =>
        Animated.timing(p, { toValue: 1, duration: DURATION_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      ),
    ).start();
  }, [progress]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {flights.map((f, i) => {
        const t = progress[i];
        // Fly from the cell to well above the top of the board area.
        const rise = f.y + cell * 2.5;
        return (
          <View key={i} style={{ position: 'absolute', left: f.x, top: f.y, width: cell, height: cell }}>
            {f.sparkles.map((s, k) => (
              <Animated.Text
                key={k}
                style={[
                  styles.sparkle,
                  {
                    color: theme.star,
                    fontSize: cell * 0.32,
                    left: cell * 0.34,
                    top: cell * 0.28,
                    opacity: t.interpolate({ inputRange: [0, 0.15, 0.3, 0.6], outputRange: [0, 0, 1, 0], extrapolate: 'clamp' }),
                    transform: [
                      { translateX: t.interpolate({ inputRange: [0.15, 0.6], outputRange: [0, s.dx], extrapolate: 'clamp' }) },
                      { translateY: t.interpolate({ inputRange: [0.15, 0.6], outputRange: [0, s.dy], extrapolate: 'clamp' }) },
                    ],
                  },
                ]}
              >
                {SPARK}
              </Animated.Text>
            ))}
            <Animated.View
              style={{
                width: cell,
                height: cell,
                opacity: t.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
                transform: [
                  // A small crouch, then up and away.
                  { translateY: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, cell * 0.12, -rise] }) },
                  { translateX: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0, f.drift] }) },
                  { scale: t.interpolate({ inputRange: [0, 0.15, 0.45, 1], outputRange: [1, 0.9, 1.35, 0.7] }) },
                  { rotate: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: ['0deg', '0deg', `${f.spin}deg`] }) },
                ],
              }}
            >
              <Canvas style={{ width: cell, height: cell }}>
                <Path path={path} color={theme.star}>
                  <CornerPathEffect r={cell * 0.035} />
                </Path>
                <Path path={path} color={theme.starOutline} style="stroke" strokeWidth={Math.max(1.5, cell * 0.045)} strokeJoin="round">
                  <CornerPathEffect r={cell * 0.035} />
                </Path>
              </Canvas>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sparkle: { position: 'absolute' },
});
