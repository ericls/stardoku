import { Canvas, CornerPathEffect, Path, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Item } from '@/core/items';
import { buildStarPath } from './boardPaths';
import { Theme } from './theme';

const ICON = 20;

const LABELS: Record<Item, { name: string; hint: string }> = {
  starReveal: { name: 'Reveal a star', hint: 'Places one star of the solution for you' },
  crossOut: { name: 'Reveal a cross', hint: 'Crosses out one cell that can’t hold a star' },
};

/**
 * One item in the game's tool row: its icon, drawn like the board's own marks, and how many are
 * left. Using one is instant (the game picks the cell), so it's disabled when none are left or
 * there's nothing to reveal.
 */
export function ItemButton({
  item,
  count,
  disabled,
  onPress,
  theme,
}: {
  item: Item;
  count: number;
  disabled: boolean;
  onPress(): void;
  theme: Theme;
}) {
  const { name, hint } = LABELS[item];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${count} left`}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: theme.border, backgroundColor: theme.surface, opacity: disabled ? 0.4 : pressed ? 0.65 : 1 },
      ]}
    >
      {item === 'starReveal' ? <StarIcon theme={theme} /> : <CrossIcon theme={theme} />}
      <Text style={[styles.count, { color: theme.text }]}>{count}</Text>
    </Pressable>
  );
}

function StarIcon({ theme }: { theme: Theme }) {
  const path = useMemo(() => buildStarPath(ICON), []);
  return (
    <Canvas style={styles.icon}>
      <Path path={path} color={theme.star}>
        <CornerPathEffect r={ICON * 0.05} />
      </Path>
      <Path path={path} color={theme.starOutline} style="stroke" strokeWidth={1.4} strokeJoin="round">
        <CornerPathEffect r={ICON * 0.05} />
      </Path>
    </Canvas>
  );
}

function CrossIcon({ theme }: { theme: Theme }) {
  const path = useMemo(() => {
    const a = ICON * 0.25;
    const c = ICON / 2;
    return Skia.PathBuilder.Make()
      .moveTo(c - a, c - a)
      .lineTo(c + a, c + a)
      .moveTo(c + a, c - a)
      .lineTo(c - a, c + a)
      .build();
  }, []);
  return (
    <Canvas style={styles.icon}>
      <Path path={path} color={theme.text} style="stroke" strokeWidth={2.6} strokeCap="round" />
    </Canvas>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    minWidth: 56,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  icon: { width: ICON, height: ICON },
  count: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
