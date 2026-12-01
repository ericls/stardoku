import { orthogonalCells } from './board';

/**
 * A 5-row digit font for spelling numbers with regions. Each digit must be one 4-connected
 * shape. Enclosed holes (inside 0, 6, 8, 9) become regions of their own, and every region needs
 * its own star, so no two holes may share a row or column: that is why 8 is drawn 4 wide and
 * slanted instead of the usual 3-wide 8, whose holes are stacked in one column.
 */
const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#', '##', '.#', '.#', '.#'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '..#', '..#'],
  '8': ['###.', '#.#.', '####', '.#.#', '.###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

/**
 * Narrower alternatives, used only when the standard shapes can't be laid out (e.g. 200 on
 * 11×11: "2 0 0" with standard digits fills the board, sealing the 2's notch against the edge,
 * and "2 00" makes the two 0s mirror images, which always leaves the puzzle two solutions).
 */
const NARROW: Record<string, string[]> = {
  '2': ['##', '.#', '##', '#.', '##'],
};

export const GLYPH_HEIGHT = 5;

/** A five-pointed star, for milestones whose number can't be drawn (see numberBoard). */
const STAR = ['..#..', '..#..', '#####', '.###.', '.#.#.'];

export interface NumberBoard {
  /** fixed[cell] = region id for digit and hole cells, -1 elsewhere (see GenerateOptions.fixed). */
  fixed: number[];
  /** Region ids drawn as digit strokes (the rest of the fixed regions are holes). */
  strokes: number[];
}

/**
 * Lays `n` out in the middle of a size×size board as fixed regions: one per digit, then one per
 * hole. Digits are separated by blank columns where that works and touch otherwise (they're
 * still separate regions with their own colors). Gap patterns and centering are tried from most
 * gaps to fewest, e.g. 200 on 11×11 becomes "2 00" with the spare column on the left: with all
 * gaps the 2's notch is sealed by the board edge, and with none by the 0 beside it.
 *
 * A hole is any pocket of free cells cut off from the main open area: inside a 0, 6, 8 or 9, or
 * a notch of a digit sealed by the board edge. Returns null if the number doesn't fit, or if it
 * needs more regions than the glyph has rows, since each region needs a star in its own row and
 * they all sit within the glyph's rows (e.g. 180: three digits and three holes).
 */
export function numberBoard(n: number, size: number): NumberBoard | null {
  return numberLayouts(n, size)[0] ?? null;
}

/**
 * Every valid layout of `n` (see numberBoard), most preferred first. A layout can be valid yet
 * never yield a puzzle with a single solution (e.g. two identical touching digits), so callers
 * that need a puzzle should try them in turn.
 */
export function numberLayouts(n: number, size: number): NumberBoard[] {
  const digits = String(n).split('');
  // Standard shapes first, then with narrow variants (digits that have one).
  const shapeSets = [digits.map((d) => DIGITS[d]), digits.map((d) => NARROW[d] ?? DIGITS[d])];
  const between = digits.length - 1;
  // Gap patterns from most gaps to fewest: bit i set = a blank column after digit i.
  const patterns = [...Array(1 << between).keys()].sort((a, b) => popcount(b) - popcount(a));
  const layouts: NumberBoard[] = [];
  const seen = new Set<string>();
  for (const shapes of shapeSets) {
    for (const pattern of patterns) {
      const gaps = [...Array(between).keys()].map((i) => (pattern >> i) & 1);
      for (const leanLeft of [true, false]) {
        const board = layoutNumber(shapes, size, gaps, leanLeft);
        const key = board?.fixed.join(',');
        if (board && !seen.has(key!)) {
          seen.add(key!);
          layouts.push(board);
        }
      }
    }
  }
  return layouts;
}

function popcount(x: number): number {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
}

function layoutNumber(shapes: string[][], size: number, gaps: number[], leanLeft: boolean): NumberBoard | null {
  if (GLYPH_HEIGHT + 2 > size) return null;
  const width = shapes.reduce((w, rows) => w + rows[0].length, 0) + gaps.reduce((a, b) => a + b, 0);
  if (width > size) return null;
  const top = Math.floor((size - GLYPH_HEIGHT) / 2);
  // With an odd amount of spare width, the extra column goes left or right of the number.
  let left = leanLeft ? Math.floor((size - width) / 2) : Math.ceil((size - width) / 2);

  const fixed = new Array<number>(size * size).fill(-1);
  const strokes: number[] = [];
  shapes.forEach((rows, id) => {
    rows.forEach((line, r) =>
      [...line].forEach((ch, c) => {
        if (ch === '#') fixed[(top + r) * size + left + c] = id;
      }),
    );
    strokes.push(id);
    left += rows[0].length + (gaps[id] ?? 0);
  });

  // Find the pockets of free cells; all but the largest (the open area around the number) are holes.
  const pockets: number[][] = [];
  const seen = new Array<boolean>(size * size).fill(false);
  for (let i = 0; i < fixed.length; i++) {
    if (fixed[i] !== -1 || seen[i]) continue;
    const pocket = [i];
    seen[i] = true;
    for (let j = 0; j < pocket.length; j++) {
      for (const nb of orthogonalCells(size, pocket[j])) {
        if (fixed[nb] === -1 && !seen[nb]) {
          seen[nb] = true;
          pocket.push(nb);
        }
      }
    }
    pockets.push(pocket);
  }
  pockets.sort((a, b) => b.length - a.length);
  let nextId = shapes.length;
  for (const pocket of pockets.slice(1)) {
    for (const c of pocket) fixed[c] = nextId;
    nextId++;
  }
  if (nextId > GLYPH_HEIGHT) return null;
  return { fixed, strokes };
}

/** A star-shaped region in the middle of the board, as a single fixed region. */
export function starBoard(size: number): NumberBoard | null {
  if (size < STAR.length + 2) return null;
  const top = Math.floor((size - STAR.length) / 2);
  const left = Math.floor((size - STAR[0].length) / 2);
  const fixed = new Array<number>(size * size).fill(-1);
  STAR.forEach((line, r) =>
    [...line].forEach((ch, c) => {
      if (ch === '#') fixed[(top + r) * size + left + c] = 0;
    }),
  );
  return { fixed, strokes: [0] };
}
