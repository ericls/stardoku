import { Canvas, CornerPathEffect, Group, Path, Rect } from '@shopify/react-native-skia';
import { memo, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, View } from 'react-native';
import { Mark, Marks, SolvedPuzzle } from '@/core/board';
import { Analysis } from '@/core/rules';
import { CellGap, RegionBorders } from '@/services/storage';
import { buildMarkPaths, buildStarPath, buildStaticPaths } from './boardPaths';
import { BoardGesture, BoardHandlers, HoldPreview } from './gesture';
import { REGION_COLORS, Theme } from './theme';

export type { BoardHandlers };

/** DOM id of the board on web. */
export const BOARD_ID = 'stardoku-board';

interface Props extends BoardHandlers {
  puzzle: SolvedPuzzle;
  marks: Marks;
  analysis: Analysis;
  cell: number;
  theme: Theme;
  patterns: boolean;
  borders: RegionBorders;
  gap: CellGap;
  disabled: boolean;
  /** A rejected star to flash red on `cell`; a new `key` replays the flash. */
  flash?: { cell: number; key: number } | null;
  /** Don't draw the stars (they're flying off in the win animation). */
  hideStars?: boolean;
}

/**
 * The whole board is one Skia canvas under one touch responder. Touches are mapped to cells from
 * the pointer position, which is what makes drag-to-paint possible: a drag can cross any number
 * of cells without per-cell widgets or hit testing.
 */
function BoardImpl(props: Props) {
  const { puzzle, marks, analysis, cell, theme, patterns, borders, gap, disabled, flash, hideStars } = props;
  const size = puzzle.size;
  const board = size * cell;

  const staticPaths = useMemo(() => buildStaticPaths(puzzle, cell, gap === 'small'), [puzzle, cell, gap]);
  const markPaths = useMemo(
    () => buildMarkPaths(puzzle, marks, analysis, cell, staticPaths.gap),
    [puzzle, marks, analysis, cell, staticPaths.gap],
  );
  const light = borders === 'light';

  // Hold preview: the cell being held and how far the star has "charged" (0..1).
  const [holdCell, setHoldCell] = useState(-1);
  const [charge] = useState(() => new Animated.Value(0));
  const [preview] = useState<HoldPreview>(() => ({
    show: (c, durationMs) => {
      setHoldCell(c);
      charge.setValue(0);
      Animated.timing(charge, {
        toValue: 1,
        duration: durationMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    hide: () => {
      charge.stopAnimation();
      charge.setValue(0);
      setHoldCell(-1);
    },
  }));

  const [gesture] = useState(() => new BoardGesture());
  useLayoutEffect(() => {
    gesture.update({ size, cell, disabled, handlers: props, preview });
  });
  const [responder] = useState(() => responderFor(gesture));

  return (
    <View
      {...responder}
      // Lets the web build target the board with CSS (see index.web.ts).
      nativeID={BOARD_ID}
      style={{ width: board, height: board }}
      accessible
      accessibilityLabel={`${size} by ${size} board, ${analysis.starCount} of ${size} stars placed`}
      accessibilityState={{ disabled }}
    >
      <Canvas style={{ width: board, height: board }} pointerEvents="none">
        {staticPaths.regions.map((path, g) => (
          <Path key={`r${g}`} path={path} color={REGION_COLORS[staticPaths.colorIndex[g]]} />
        ))}
        {/* Dims only the cells, so the gaps between spaced cells stay transparent. */}
        {theme.boardDim > 0 && (
          <Group clip={staticPaths.cells}>
            <Rect x={0} y={0} width={board} height={board} color="black" opacity={theme.boardDim} />
          </Group>
        )}
        {patterns &&
          staticPaths.patterns.map((pattern, g) => (
            <Group key={`p${g}`} clip={staticPaths.regions[g]}>
              <Path
                path={pattern.path}
                color={theme.pattern}
                style={pattern.fill ? 'fill' : 'stroke'}
                strokeWidth={Math.max(1, cell * 0.028)}
              />
            </Group>
          ))}
        <Path path={markPaths.conflictCells} color={theme.conflict} opacity={0.26} />
        <Group clip={markPaths.conflictCells}>
          <Path
            path={markPaths.conflictHatch}
            color={theme.conflict}
            opacity={0.55}
            style="stroke"
            strokeWidth={Math.max(1, cell * 0.03)}
          />
        </Group>
        {/* Spaced cells have no lines: the gaps show what's behind the board. Edge to edge, the grid
            takes the border color. */}
        {staticPaths.gap === 0 && (
          <Path
            path={staticPaths.grid}
            color={light ? theme.gridLineLight : theme.gridLine}
            style="stroke"
            strokeWidth={1}
          />
        )}
        {staticPaths.gap === 0 && borders !== 'hidden' && (
          <Path
            path={staticPaths.borders}
            color={light ? theme.regionBorderLight : theme.regionBorder}
            style="stroke"
            strokeWidth={staticPaths.borderWidth}
            strokeCap="square"
          />
        )}
        <Path
          path={markPaths.autoXs}
          color={theme.mark}
          opacity={0.38}
          style="stroke"
          strokeWidth={markPaths.xWidth}
          strokeCap="round"
        />
        <Path
          path={markPaths.xs}
          color={theme.mark}
          opacity={0.7}
          style="stroke"
          strokeWidth={markPaths.xWidth}
          strokeCap="round"
        />
        <Path
          path={markPaths.lockedXs}
          color={theme.conflict}
          opacity={0.85}
          style="stroke"
          strokeWidth={markPaths.xWidth * 1.15}
          strokeCap="round"
        />
        {!hideStars &&
          [
          { path: markPaths.stars, fill: theme.star },
          { path: markPaths.conflictStars, fill: theme.conflict },
        ].map(({ path, fill }, k) => (
          <Group key={`s${k}`}>
            <Path path={path} color={fill}>
              <CornerPathEffect r={cell * 0.035} />
            </Path>
            <Path
              path={path}
              color={theme.starOutline}
              style="stroke"
              strokeWidth={Math.max(1.5, cell * 0.045)}
              strokeJoin="round"
            >
              <CornerPathEffect r={cell * 0.035} />
            </Path>
          </Group>
        ))}
      </Canvas>
      {flash && <RejectedStar key={flash.key} cell={cell} index={flash.cell} size={size} theme={theme} />}
      {holdCell !== -1 && marks[holdCell] !== Mark.Star && (
        <HoldGhost cell={cell} index={holdCell} size={size} charge={charge} theme={theme} />
      )}
    </View>
  );
}

/** A red star that pops and fades where a wrong star was refused (story mode's sparks). */
function RejectedStar({ cell, index, size, theme }: { cell: number; index: number; size: number; theme: Theme }) {
  const path = useMemo(() => buildStarPath(cell), [cell]);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [t]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (index % size) * cell,
        top: Math.floor(index / size) * cell,
        width: cell,
        height: cell,
        opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.9, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.15, 0.9] }) }],
      }}
    >
      <Canvas style={{ width: cell, height: cell }}>
        <Path path={path} color={theme.conflict}>
          <CornerPathEffect r={cell * 0.035} />
        </Path>
        <Path path={path} color={theme.starOutline} style="stroke" strokeWidth={Math.max(1.5, cell * 0.045)} strokeJoin="round">
          <CornerPathEffect r={cell * 0.035} />
        </Path>
      </Canvas>
    </Animated.View>
  );
}

/** A star that grows and firms up under the finger while a long-press is in progress. */
function HoldGhost({
  cell,
  index,
  size,
  charge,
  theme,
}: {
  cell: number;
  index: number;
  size: number;
  charge: Animated.Value;
  theme: Theme;
}) {
  const path = useMemo(() => buildStarPath(cell), [cell]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (index % size) * cell,
        top: Math.floor(index / size) * cell,
        width: cell,
        height: cell,
        opacity: charge.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.85] }),
        transform: [{ scale: charge.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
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
  );
}

/** The board's single touch handler: converts responder events to board coordinates for `gesture`. */
function responderFor(gesture: BoardGesture) {
  // locationX/Y can be relative to a child view on some platforms. Page coordinates minus an
  // origin fixed at touch-down stay consistent for the whole gesture.
  const origin = { x: 0, y: 0 };
  return {
    onStartShouldSetResponder: () => gesture.enabled,
    onMoveShouldSetResponder: () => gesture.enabled,
    // Don't let a parent (or the navigator) steal a touch that's marking the board.
    onResponderTerminationRequest: () => !gesture.active,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { locationX, locationY, pageX, pageY } = e.nativeEvent;
      origin.x = pageX - locationX;
      origin.y = pageY - locationY;
      gesture.down(locationX, locationY);
    },
    onResponderMove: (e: GestureResponderEvent) => {
      gesture.move(e.nativeEvent.pageX - origin.x, e.nativeEvent.pageY - origin.y);
    },
    onResponderRelease: () => gesture.up(),
    onResponderTerminate: () => gesture.cancel(),
  };
}

export const Board = memo(BoardImpl);
