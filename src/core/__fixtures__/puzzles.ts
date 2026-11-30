import { Puzzle } from '../board';

/** Builds a puzzle from rows of region letters, e.g. ["AAB", ...]. */
export function puzzleFrom(rows: string[]): Puzzle {
  const size = rows.length;
  const regions = rows.flatMap((row) => [...row].map((ch) => ch.charCodeAt(0) - 65));
  return { size, regions };
}

/** A 5×5 whose only solution is [0, 2, 4, 1, 3] (column per row), confirmed by brute force in the tests. */
export const FIVE = puzzleFrom([
  'AAAAA',
  'ADBCC',
  'ADDCC',
  'DDDCC',
  'DDDEE',
]);
export const FIVE_SOLUTION = [0, 2, 4, 1, 3];

/** Every solution by trying all column permutations; slow but obviously correct, for checking the solver. */
export function bruteForce(puzzle: Puzzle): number[][] {
  const { size, regions } = puzzle;
  const out: number[][] = [];
  const cols: number[] = [];
  const used = new Array<boolean>(size).fill(false);
  const walk = () => {
    if (cols.length === size) {
      if (new Set(cols.map((c, r) => regions[r * size + c])).size === size) out.push(cols.slice());
      return;
    }
    for (let c = 0; c < size; c++) {
      if (used[c] || (cols.length > 0 && Math.abs(cols[cols.length - 1] - c) <= 1)) continue;
      used[c] = true;
      cols.push(c);
      walk();
      cols.pop();
      used[c] = false;
    }
  };
  walk();
  return out;
}

/** A random, connected region map: often unsolvable or ambiguous, which is what some tests want. */
export function randomRegions(size: number, rng: () => number): number[] {
  const regions = new Array<number>(size * size).fill(-1);
  const seeds = new Set<number>();
  while (seeds.size < size) seeds.add(Math.floor(rng() * size * size));
  [...seeds].forEach((cell, g) => (regions[cell] = g));
  let left = size * size - size;
  while (left > 0) {
    const i = Math.floor(rng() * size * size);
    if (regions[i] !== -1) continue;
    const r = Math.floor(i / size);
    const c = i % size;
    const nbs = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]
      .filter(([a, b]) => a >= 0 && a < size && b >= 0 && b < size)
      .map(([a, b]) => regions[a * size + b])
      .filter((g) => g !== -1);
    if (nbs.length === 0) continue;
    regions[i] = nbs[Math.floor(rng() * nbs.length)];
    left--;
  }
  return regions;
}
