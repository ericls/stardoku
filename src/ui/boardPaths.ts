import { Skia, SkPath, SkPathBuilder } from '@shopify/react-native-skia';
import { isX, Mark, Marks, Puzzle } from '@/core/board';
import { Analysis } from '@/core/rules';
import { createRng, hashSeed, shuffle } from '@/core/rng';

/** Paths that only change with the puzzle or the board's pixel size. */
export interface StaticPaths {
  regions: SkPath[];
  /** Every cell's area (all regions together). */
  cells: SkPath;
  /** Index into REGION_COLORS for each region. */
  colorIndex: number[];
  grid: SkPath;
  borders: SkPath;
  borderWidth: number;
  /** Space between cells (0 when they're drawn edge to edge). Gapped boards have no lines. */
  gap: number;
  patterns: Pattern[];
}

export interface Pattern {
  path: SkPath;
  fill: boolean;
}

/** Paths that change with every move. */
export interface MarkPaths {
  xs: SkPath;
  autoXs: SkPath;
  /** Xs locked where a star was refused (challenges); drawn in the conflict color. */
  lockedXs: SkPath;
  /** Xs revealed by the cross-out item; drawn solid, like a given. */
  revealedXs: SkPath;
  stars: SkPath;
  conflictStars: SkPath;
  conflictCells: SkPath;
  conflictHatch: SkPath;
  xWidth: number;
}

const builder = () => Skia.PathBuilder.Make();

/**
 * With `gapped`, cells are drawn as tiles with a transparent gap as wide as a region border between
 * them. The cell pitch doesn't change, so touches still map to cells the same way.
 */
export function buildStaticPaths(
  puzzle: Puzzle & { featured?: readonly number[] },
  cell: number,
  gapped: boolean,
): StaticPaths {
  const { size, regions } = puzzle;
  const board = size * cell;
  const regionBuilders = Array.from({ length: size }, builder);
  const cells = builder();
  const grid = builder();
  const borders = builder();
  const borderWidth = Math.max(2, Math.round(cell * 0.06));
  const gap = gapped ? borderWidth : 0;

  for (let i = 0; i < size * size; i++) {
    const r = Math.floor(i / size);
    const c = i % size;
    const x = c * cell;
    const y = r * cell;
    addCell(regionBuilders[regions[i]], x, y, cell, gap);
    addCell(cells, x, y, cell, gap);
    if (c < size - 1) {
      const target = regions[i + 1] !== regions[i] ? borders : grid;
      target.moveTo(x + cell, y).lineTo(x + cell, y + cell);
    }
    if (r < size - 1) {
      const target = regions[i + size] !== regions[i] ? borders : grid;
      target.moveTo(x, y + cell).lineTo(x + cell, y + cell);
    }
  }
  const half = borderWidth / 2;
  borders.addRect(Skia.XYWHRect(half, half, board - borderWidth, board - borderWidth));

  const colorIndex = assignColors(puzzle);

  return {
    regions: regionBuilders.map((b) => b.build()),
    cells: cells.build(),
    colorIndex,
    grid: grid.build(),
    borders: borders.build(),
    borderWidth,
    gap,
    patterns: Array.from({ length: size }, (_, k) => buildPattern(k, size, cell)),
  };
}

/** The most saturated, mutually distinct palette entries, for featured regions (e.g. digits). */
const FEATURED_COLORS = [0, 1, 5, 3, 6];

/**
 * Index into REGION_COLORS per region. Uses the first N (most distinct) colors, spread over
 * regions in a puzzle-specific order so region 0 (top of the board) isn't always blue. Featured
 * regions get the boldest colors so, e.g., the digits on a milestone board read clearly.
 */
function assignColors(puzzle: Puzzle & { featured?: readonly number[] }): number[] {
  const { size, regions } = puzzle;
  const featured = (puzzle.featured ?? []).slice(0, FEATURED_COLORS.length);
  const bold = FEATURED_COLORS.filter((c) => c < size).slice(0, featured.length);
  const rest = shuffle(
    createRng(hashSeed(size, ...regions)),
    [...Array(size).keys()].filter((c) => !bold.includes(c)),
  );
  return [...Array(size).keys()].map((g) => {
    const f = featured.indexOf(g);
    return f >= 0 && f < bold.length ? bold[f] : rest.shift()!;
  });
}

/** One distinct texture per region, covering the whole board; drawn clipped to its region. */
function buildPattern(kind: number, size: number, cell: number): Pattern {
  const b = builder();
  const board = size * cell;
  const step = cell / 3;
  const centers = (fn: (cx: number, cy: number) => void) => {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) fn(c * cell + cell / 2, r * cell + cell / 2);
  };
  const diagonal = (dir: 1 | -1) => {
    for (let t = -board; t <= board * 2; t += step) {
      if (dir === 1) b.moveTo(t, 0).lineTo(t - board, board);
      else b.moveTo(t - board, 0).lineTo(t, board);
    }
  };
  const lines = (horizontal: boolean) => {
    for (let t = step / 2; t < board; t += step) {
      if (horizontal) b.moveTo(0, t).lineTo(board, t);
      else b.moveTo(t, 0).lineTo(t, board);
    }
  };

  switch (kind % 11) {
    case 0:
      diagonal(1);
      return { path: b.build(), fill: false };
    case 1:
      diagonal(-1);
      return { path: b.build(), fill: false };
    case 2:
      lines(true);
      return { path: b.build(), fill: false };
    case 3:
      lines(false);
      return { path: b.build(), fill: false };
    case 4:
      // Four small dots per cell.
      for (let y = cell / 4; y < board; y += cell / 2)
        for (let x = cell / 4; x < board; x += cell / 2) b.addCircle(x, y, cell * 0.05);
      return { path: b.build(), fill: true };
    case 5:
      lines(true);
      lines(false);
      return { path: b.build(), fill: false };
    case 6:
      centers((x, y) => b.addCircle(x, y, cell * 0.2));
      return { path: b.build(), fill: false };
    case 7:
      diagonal(1);
      diagonal(-1);
      return { path: b.build(), fill: false };
    case 8:
      centers((x, y) => b.addRect(Skia.XYWHRect(x - cell * 0.16, y - cell * 0.16, cell * 0.32, cell * 0.32)));
      return { path: b.build(), fill: false };
    case 9:
      centers((x, y) => b.addCircle(x, y, cell * 0.12));
      return { path: b.build(), fill: true };
    default:
      centers((x, y) => {
        const a = cell * 0.18;
        b.moveTo(x - a, y).lineTo(x + a, y).moveTo(x, y - a).lineTo(x, y + a);
      });
      return { path: b.build(), fill: false };
  }
}

/**
 * A cell's area: the whole cell, or a slightly rounded tile `gap` smaller when cells are spaced.
 * `scale` shrinks it about its centre (the board's intro).
 */
function addCell(b: SkPathBuilder, x: number, y: number, cell: number, gap: number, scale = 1): void {
  const side = (cell - gap) * scale;
  const inset = (cell - side) / 2;
  const rect = Skia.XYWHRect(x + inset, y + inset, side, side);
  if (gap > 0) b.addRRect(Skia.RRectXY(rect, gap * scale, gap * scale));
  else b.addRect(rect);
}

/** Region and cell areas for one frame of the board's intro, each cell at `scaleAt(row, col)`. */
export function buildIntroCells(
  puzzle: Puzzle,
  cell: number,
  gap: number,
  scaleAt: (row: number, col: number) => number,
): Pick<StaticPaths, 'regions' | 'cells'> {
  const { size, regions } = puzzle;
  const regionBuilders = Array.from({ length: size }, builder);
  const cells = builder();
  for (let i = 0; i < size * size; i++) {
    const r = Math.floor(i / size);
    const c = i % size;
    const scale = scaleAt(r, c);
    if (scale <= 0) continue;
    addCell(regionBuilders[regions[i]], c * cell, r * cell, cell, gap, scale);
    addCell(cells, c * cell, r * cell, cell, gap, scale);
  }
  return { regions: regionBuilders.map((b) => b.build()), cells: cells.build() };
}

export function buildMarkPaths(puzzle: Puzzle, marks: Marks, analysis: Analysis, cell: number, gap: number): MarkPaths {
  const { size } = puzzle;
  const xs = builder();
  const autoXs = builder();
  const lockedXs = builder();
  const revealedXs = builder();
  const stars = builder();
  const conflictStars = builder();
  const conflictCells = builder();
  const conflictHatch = builder();
  const xa = cell * 0.17;

  for (let i = 0; i < size * size; i++) {
    const x = (i % size) * cell;
    const y = Math.floor(i / size) * cell;
    const m = marks[i];
    if (analysis.conflictCells[i]) {
      addCell(conflictCells, x, y, cell, gap);
      // Diagonal hatching inside the cell, so conflicts don't rely on red alone.
      for (let t = cell / 4; t < cell * 2; t += cell / 4) {
        const x0 = x + Math.min(t, cell);
        const y0 = y + Math.max(0, t - cell);
        const x1 = x + Math.max(0, t - cell);
        const y1 = y + Math.min(t, cell);
        conflictHatch.moveTo(x0, y0).lineTo(x1, y1);
      }
    }
    if (isX(m)) {
      const target =
        m === Mark.AutoX ? autoXs : m === Mark.LockedX ? lockedXs : m === Mark.RevealedX ? revealedXs : xs;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      target
        .moveTo(cx - xa, cy - xa)
        .lineTo(cx + xa, cy + xa)
        .moveTo(cx + xa, cy - xa)
        .lineTo(cx - xa, cy + xa);
    } else if (m === Mark.Star) {
      addStar(analysis.conflictStars[i] ? conflictStars : stars, x, y, cell);
    }
  }

  return {
    xs: xs.build(),
    autoXs: autoXs.build(),
    lockedXs: lockedXs.build(),
    revealedXs: revealedXs.build(),
    stars: stars.build(),
    conflictStars: conflictStars.build(),
    conflictCells: conflictCells.build(),
    conflictHatch: conflictHatch.build(),
    xWidth: Math.max(1.5, cell * 0.06),
  };
}

/**
 * A five-pointed star in unit-cell coordinates. It sits a touch below centre because a star's
 * visual mass is in its lower half; the points get rounded when drawn (CornerPathEffect).
 */
const STAR: [number, number][] = (() => {
  const outer = 0.4;
  const inner = outer * 0.45;
  const cx = 0.5;
  const cy = 0.53;
  return Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
})();

/** A single star filling a cell-sized box at the origin (for the hold preview). */
export function buildStarPath(cell: number): SkPath {
  const b = builder();
  addStar(b, 0, 0, cell);
  return b.build();
}

/** Stars `from` (inclusive) to `to` (exclusive) of a horizontal row of `size`-pt stars, `pitch` apart. */
export function buildStarRow(from: number, to: number, size: number, pitch: number): SkPath {
  const b = builder();
  for (let i = from; i < to; i++) addStar(b, i * pitch, 0, size);
  return b.build();
}

function addStar(b: SkPathBuilder, x: number, y: number, cell: number): void {
  b.addPoly(
    STAR.map(([u, v]) => ({ x: x + u * cell, y: y + v * cell })),
    true,
  );
}
