/**
 * Board model. Cells are addressed by a flat index `row * size + col`.
 * `regions[i]` is the color region (0..size-1) of cell i.
 */
export interface Puzzle {
  readonly size: number;
  readonly regions: readonly number[];
}

/** A puzzle together with its (unique) solution: `solution[row]` is the column of that row's star. */
export interface SolvedPuzzle extends Puzzle {
  readonly solution: readonly number[];
  /** Regions to draw prominently, e.g. the digits on a milestone board. */
  readonly featured?: readonly number[];
}

export const Mark = {
  Empty: 0,
  /** X placed by the player. */
  X: 1,
  /** X placed automatically by the auto-X setting. Behaves like X for the player. */
  AutoX: 2,
  Star: 3,
  /**
   * An X that can't be changed for the rest of the round: where a star was refused in a
   * challenge (story mode's current level). Behaves like X otherwise.
   */
  LockedX: 4,
  /** An X revealed by the cross-out item: also locked for the rest of the round, but drawn as a given. */
  RevealedX: 5,
} as const;
// eslint-disable-next-line @typescript-eslint/no-redeclare -- value + type pair, used like an enum
export type Mark = (typeof Mark)[keyof typeof Mark];

export type Marks = readonly Mark[];

export function rowOf(size: number, i: number): number {
  return Math.floor(i / size);
}

export function colOf(size: number, i: number): number {
  return i % size;
}

export function isX(m: Mark): boolean {
  return m === Mark.X || m === Mark.AutoX || m === Mark.LockedX || m === Mark.RevealedX;
}

export function emptyMarks(size: number): Mark[] {
  return new Array<Mark>(size * size).fill(Mark.Empty);
}

/** The up-to-8 cells touching cell i (including diagonals). */
export function touchingCells(size: number, i: number): number[] {
  const r = rowOf(size, i);
  const c = colOf(size, i);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
    }
  }
  return out;
}

/** The up-to-4 orthogonal neighbours of cell i. */
export function orthogonalCells(size: number, i: number): number[] {
  const r = rowOf(size, i);
  const c = colOf(size, i);
  const out: number[] = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

/** Every cell a star at i rules out: its row, column, region and touching cells (excluding i). */
export function attackedCells(puzzle: Puzzle, i: number): number[] {
  const { size, regions } = puzzle;
  const r = rowOf(size, i);
  const c = colOf(size, i);
  const seen = new Set<number>(touchingCells(size, i));
  for (let j = 0; j < size * size; j++) {
    if (j === i) continue;
    if (rowOf(size, j) === r || colOf(size, j) === c || regions[j] === regions[i]) seen.add(j);
  }
  return [...seen];
}

/** Checks the region map is well-formed: right length, ids 0..size-1, each region non-empty and 4-connected. */
export function validateRegions(puzzle: Puzzle): boolean {
  const { size, regions } = puzzle;
  if (size < 1 || regions.length !== size * size) return false;
  const cellsByRegion: number[][] = Array.from({ length: size }, () => []);
  for (let i = 0; i < regions.length; i++) {
    const g = regions[i];
    if (!Number.isInteger(g) || g < 0 || g >= size) return false;
    cellsByRegion[g].push(i);
  }
  return cellsByRegion.every((cells) => cells.length > 0 && isConnected(size, regions, cells[0], cells.length));
}

function isConnected(size: number, regions: readonly number[], start: number, expected: number): boolean {
  const g = regions[start];
  const seen = new Set<number>([start]);
  const stack = [start];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const nb of orthogonalCells(size, cur)) {
      if (regions[nb] === g && !seen.has(nb)) {
        seen.add(nb);
        stack.push(nb);
      }
    }
  }
  return seen.size === expected;
}
