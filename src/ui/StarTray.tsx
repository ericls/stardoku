import { Canvas, CornerPathEffect, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { View } from 'react-native';
import { buildStarRow } from './boardPaths';
import { Theme } from './theme';

/**
 * The stars still to place, shown above the board: one icon per star the puzzle needs, gold while
 * it's still to be placed and faint once it's on the board, so the tray empties as the board fills.
 */
export function StarTray({ total, placed, maxWidth, theme }: { total: number; placed: number; maxWidth: number; theme: Theme }) {
  const left = Math.max(0, total - placed);
  // Star size: up to 18pt, smaller when many stars must fit.
  const pitch = Math.max(1, Math.min(20, Math.floor(maxWidth / total)));
  const size = pitch * 0.92;
  const paths = useMemo(
    () => ({ remaining: buildStarRow(0, left, size, pitch), placed: buildStarRow(left, total, size, pitch) }),
    [left, total, size, pitch],
  );
  const width = pitch * (total - 1) + size;
  const stroke = Math.max(1, size * 0.07);
  return (
    <View
      accessible
      accessibilityLabel={left === 1 ? '1 star left to place' : `${left} of ${total} stars left to place`}
      style={{ width, height: size }}
    >
      <Canvas style={{ width, height: size }}>
        <Path path={paths.placed} color={theme.textMuted} opacity={0.35} style="stroke" strokeWidth={stroke} strokeJoin="round">
          <CornerPathEffect r={size * 0.05} />
        </Path>
        <Path path={paths.remaining} color={theme.star}>
          <CornerPathEffect r={size * 0.05} />
        </Path>
        <Path path={paths.remaining} color={theme.starOutline} style="stroke" strokeWidth={stroke} strokeJoin="round">
          <CornerPathEffect r={size * 0.05} />
        </Path>
      </Canvas>
    </View>
  );
}
