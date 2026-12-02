import { Canvas, Circle, CornerPathEffect, Group, Path, Rect } from '@shopify/react-native-skia';
import { memo, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, View } from 'react-native';
import { Mark, Marks, SolvedPuzzle } from '@/core/board';
import { Analysis } from '@/core/rules';
import { CellGap, RegionBorders } from '@/services/storage';
import { buildIntroCells, buildMarkPaths, buildStarPath, buildStaticPaths } from './boardPaths';
import { BoardGesture, BoardHandlers, HoldPreview } from './gesture';
import { cellScale, detailOpacity, fadeOpacity, useIntro } from './intro';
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
  /** A cell the cross-out item just revealed, to highlight; a new `key` replays it. */
  revealed?: { cell: number; key: number } | null;
  /** Don't draw the stars (they're flying off in the win animation). */
  hideStars?: boolean;
  /** Reduced motion (`null` until known; see useReduceMotion): animations fade instead of moving. */
  reduceMotion: boolean | null;
}

/**
 * The whole board is one Skia canvas under one touch responder. Touches are mapped to cells from
 * the pointer position, which is what makes drag-to-paint possible: a drag can cross any number
 * of cells without per-cell widgets or hit testing.
 */
function BoardImpl(props: Props) {
  const { puzzle, marks, analysis, cell, theme, patterns, borders, gap, disabled, flash, revealed, hideStars, reduceMotion } =
    props;
  const size = puzzle.size;
  const board = size * cell;

  const staticPaths = useMemo(() => buildStaticPaths(puzzle, cell, gap === 'small'), [puzzle, cell, gap]);
  const markPaths = useMemo(
    () => buildMarkPaths(puzzle, marks, analysis, cell, staticPaths.gap),
    [puzzle, marks, analysis, cell, staticPaths.gap],
  );
  const light = borders === 'light';

  // The entrance: cells pop in as a wave, then lines and marks fade in (or, with reduced motion,
  // the board just fades in). The canvas is redrawn every frame until it's done.
  const reduce = reduceMotion === true;
  const intro = useIntro(puzzle, reduceMotion);
  const introCells = useMemo(
    () =>
      intro < 1 && !reduce
        ? buildIntroCells(puzzle, cell, staticPaths.gap, (r, c) => cellScale(intro, r, c, size))
        : null,
    [intro, reduce, puzzle, cell, staticPaths.gap, size],
  );
  const areas = introCells ?? staticPaths;

  // A star that just appeared (placed, or brought back by redo) plays its landing. Only a single
  // new star counts, so loading or resetting a board doesn't set off a burst.
  const [landing, setLanding] = useState<{ cell: number; key: number } | null>(null);
  const [seenMarks, setSeenMarks] = useState(marks);
  if (seenMarks !== marks) {
    setSeenMarks(marks);
    const placed = newStars(seenMarks, marks);
    if (placed.length === 1) setLanding({ cell: placed[0], key: (landing?.key ?? 0) + 1 });
  }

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
        <Group opacity={reduce ? fadeOpacity(intro) : 1}>
          {areas.regions.map((path, g) => (
            <Path key={`r${g}`} path={path} color={REGION_COLORS[staticPaths.colorIndex[g]]} />
          ))}
          {/* Dims only the cells, so the gaps between spaced cells stay transparent. */}
          {theme.boardDim > 0 && (
            <Group clip={areas.cells}>
              <Rect x={0} y={0} width={board} height={board} color="black" opacity={theme.boardDim} />
            </Group>
          )}
          <Group opacity={reduce ? 1 : detailOpacity(intro)}>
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
            {/* A given: solid and a little bolder than the player's own Xs. */}
            <Path
              path={markPaths.revealedXs}
              color={theme.mark}
              style="stroke"
              strokeWidth={markPaths.xWidth * 1.35}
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
          </Group>
        </Group>
      </Canvas>
      {landing && !hideStars && marks[landing.cell] === Mark.Star && (
        <StarLanding
          key={landing.key}
          cell={cell}
          index={landing.cell}
          size={size}
          theme={theme}
          conflict={analysis.conflictStars[landing.cell]}
          reduceMotion={reduce}
          onDone={() => setLanding((l) => (l?.key === landing.key ? null : l))}
        />
      )}
      {flash && (
        <RejectedStar key={flash.key} cell={cell} index={flash.cell} size={size} theme={theme} reduceMotion={reduce} />
      )}
      {revealed && (
        <RevealGlow key={revealed.key} cell={cell} index={revealed.cell} size={size} theme={theme} reduceMotion={reduce} />
      )}
      {holdCell !== -1 && marks[holdCell] !== Mark.Star && (
        <HoldGhost cell={cell} index={holdCell} size={size} charge={charge} theme={theme} reduceMotion={reduce} />
      )}
    </View>
  );
}

/** Cells that hold a star in `marks` but didn't in `prev`. */
function newStars(prev: Marks, marks: Marks): number[] {
  if (prev.length !== marks.length) return [];
  const cells: number[] = [];
  marks.forEach((m, i) => {
    if (m === Mark.Star && prev[i] !== Mark.Star) cells.push(i);
  });
  return cells;
}

/** One star filling a cell-sized canvas, drawn like the board's stars. */
function StarCanvas({ cell, color, theme }: { cell: number; color: string; theme: Theme }) {
  const path = useMemo(() => buildStarPath(cell), [cell]);
  return (
    <Canvas style={{ width: cell, height: cell }}>
      <Path path={path} color={color}>
        <CornerPathEffect r={cell * 0.035} />
      </Path>
      <Path path={path} color={theme.starOutline} style="stroke" strokeWidth={Math.max(1.5, cell * 0.045)} strokeJoin="round">
        <CornerPathEffect r={cell * 0.035} />
      </Path>
    </Canvas>
  );
}

const LANDING_MS = 650;
const LANDING_REDUCED_MS = 800;
/** Directions of the star's five points, for the sparkles. */
const POINTS = Array.from({ length: 5 }, (_, k) => -Math.PI / 2 + (k * 2 * Math.PI) / 5);

/**
 * A star settling in: a soft halo spreads from it, the star swells a little and settles, and five
 * tiny sparkles drift out from its points. With reduced motion nothing moves or scales: the halo
 * and sparkles just glow and fade in place. A star that breaks a rule gets the halo alone.
 */
function StarLanding(props: {
  cell: number;
  index: number;
  size: number;
  theme: Theme;
  conflict: boolean;
  reduceMotion: boolean;
  onDone: () => void;
}) {
  const { cell, index, size, theme, conflict, reduceMotion, onDone } = props;
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(t, {
      toValue: 1,
      duration: reduceMotion ? LANDING_REDUCED_MS : LANDING_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => finished && onDone());
    return () => animation.stop();
    // Runs once per landing (the parent keys each one).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const color = conflict ? theme.conflict : theme.star;
  // The star's centre sits a touch below the cell's (see STAR in boardPaths).
  const cx = cell / 2;
  const cy = cell * 0.53;
  const halo = cell * 1.5;
  const stroke = Math.max(1.5, cell * 0.05);
  const dot = Math.max(3, cell * 0.08);
  const fade = (peak: number, at: number) =>
    t.interpolate({ inputRange: [0, at, 1], outputRange: [0, peak, 0] });

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (index % size) * cell,
        top: Math.floor(index / size) * cell,
        width: cell,
        height: cell,
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          left: cx - halo / 2,
          top: cy - halo / 2,
          width: halo,
          height: halo,
          opacity: fade(reduceMotion ? 0.7 : 0.85, reduceMotion ? 0.35 : 0.12),
          transform: [{ scale: reduceMotion ? 0.72 : t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }],
        }}
      >
        <Canvas style={{ width: halo, height: halo }}>
          <Circle cx={halo / 2} cy={halo / 2} r={halo / 2 - stroke} color={color} style="stroke" strokeWidth={stroke} />
        </Canvas>
      </Animated.View>
      {!conflict &&
        POINTS.map((angle, k) => {
          // Sparkles start near the star's points and drift outwards (or, reduced, twinkle in place).
          const near = cell * 0.45;
          const far = cell * 0.72;
          const at = (d: number) => ({ x: cx + Math.cos(angle) * d - dot / 2, y: cy + Math.sin(angle) * d - dot / 2 });
          const from = at(reduceMotion ? (near + far) / 2 : near);
          const to = at(far);
          return (
            <Animated.View
              key={k}
              style={{
                position: 'absolute',
                left: from.x,
                top: from.y,
                width: dot,
                height: dot,
                borderRadius: dot / 2,
                backgroundColor: color,
                opacity: fade(1, reduceMotion ? 0.35 : 0.2),
                transform: reduceMotion
                  ? []
                  : [
                      { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.x - from.x] }) },
                      { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.y - from.y] }) },
                      { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
                    ],
              }}
            />
          );
        })}
      {/* Over the board's own star, so it looks like that star swelling and settling. */}
      {!reduceMotion && (
        <Animated.View
          style={{
            position: 'absolute',
            transform: [{ scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.14, 1] }) }],
          }}
        >
          <StarCanvas cell={cell} color={color} theme={theme} />
        </Animated.View>
      )}
    </View>
  );
}

/**
 * A red star that pops and fades where a wrong star was refused (story mode's sparks). With
 * reduced motion it fades without the pop.
 */
function RejectedStar(props: { cell: number; index: number; size: number; theme: Theme; reduceMotion: boolean }) {
  const { cell, index, size, theme, reduceMotion } = props;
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
        transform: reduceMotion ? [] : [{ scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.15, 0.9] }) }],
      }}
    >
      <StarCanvas cell={cell} color={theme.conflict} theme={theme} />
    </Animated.View>
  );
}

/**
 * Draws the eye to a cell an item revealed: the cell lights up and a ring spreads from it, then
 * both fade. With reduced motion the ring glows in place instead of spreading.
 */
function RevealGlow(props: { cell: number; index: number; size: number; theme: Theme; reduceMotion: boolean }) {
  const { cell, index, size, theme, reduceMotion } = props;
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [t]);
  const ring = cell * 1.6;
  const stroke = Math.max(1.5, cell * 0.05);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (index % size) * cell,
        top: Math.floor(index / size) * cell,
        width: cell,
        height: cell,
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          backgroundColor: theme.surface,
          opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.6, 0] }),
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          left: (cell - ring) / 2,
          top: (cell - ring) / 2,
          width: ring,
          height: ring,
          opacity: t.interpolate({ inputRange: [0, reduceMotion ? 0.35 : 0.12, 1], outputRange: [0, 0.9, 0] }),
          transform: [{ scale: reduceMotion ? 0.7 : t.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        }}
      >
        <Canvas style={{ width: ring, height: ring }}>
          <Circle cx={ring / 2} cy={ring / 2} r={ring / 2 - stroke} color={theme.accent} style="stroke" strokeWidth={stroke} />
        </Canvas>
      </Animated.View>
    </View>
  );
}

/**
 * A star that grows and firms up under the finger while a long-press is in progress. With reduced
 * motion it stays full size and only firms up.
 */
function HoldGhost({
  cell,
  index,
  size,
  charge,
  theme,
  reduceMotion,
}: {
  cell: number;
  index: number;
  size: number;
  charge: Animated.Value;
  theme: Theme;
  reduceMotion: boolean;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (index % size) * cell,
        top: Math.floor(index / size) * cell,
        width: cell,
        height: cell,
        opacity: charge.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion ? 0.15 : 0.3, 0.85] }),
        transform: reduceMotion ? [] : [{ scale: charge.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
      }}
    >
      <StarCanvas cell={cell} color={theme.star} theme={theme} />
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
