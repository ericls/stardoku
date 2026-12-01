import { orthogonalCells, SolvedPuzzle, validateRegions } from './board';
import { Difficulty, difficultyOf } from './difficulty';
import { solveLogically, Technique } from './logic';
import { createRng, Rng, shuffle } from './rng';
import { Solution, solve } from './solver';

export const MIN_SIZE = 5;
export const MAX_SIZE = 11;

export interface GeneratedPuzzle extends SolvedPuzzle {
  readonly solution: Solution;
  readonly seed: number;
  /** The hardest deduction needed to solve it; no guessing is ever needed. */
  readonly technique: Technique;
  readonly difficulty: Difficulty;
  /** Weighted count of deduction steps (see LogicResult.effort). */
  readonly effort: number;
}

export interface GenerateOptions {
  size: number;
  seed: number;
  /** Only accept puzzles of this difficulty. */
  difficulty?: Difficulty;
  /**
   * Regions that must appear exactly as given (e.g. digits spelled out on the board):
   * fixed[cell] is a region id 0..k-1, or -1 for cells the generator may use freely.
   * Fixed region ids must be 0..k-1 and each region connected.
   */
  fixed?: readonly number[];
  /** Give up and return null after this many attempts. Unlimited by default. */
  maxAttempts?: number;
}

/**
 * Builds a puzzle with exactly one solution that can be reached by deduction alone:
 * 1. place N non-touching stars, one per row and column (and one per fixed region);
 * 2. grow one region outward from each remaining star, through the free cells;
 * 3. while the solver finds a second solution, move a free cell that the other solution relies
 *    on into a neighbouring free region, which breaks that solution while keeping ours;
 * 4. keep the puzzle only if the logic solver finishes it without guessing (most do), and, when
 *    a difficulty is requested, only if its hardest deduction matches it.
 * Otherwise start again. Without fixed regions every difficulty occurs at every size (the
 * rarest, hard 5×5, about 2% of the time), so this terminates quickly.
 */
export function generate(options: GenerateOptions): GeneratedPuzzle | null {
  const { size, seed, difficulty, fixed, maxAttempts = Infinity } = options;
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new RangeError(`size must be an integer in [${MIN_SIZE}, ${MAX_SIZE}]`);
  }
  const k = fixed ? fixedRegionCount(size, fixed) : 0;
  const rng = createRng(seed);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = fixed ? placeStarsAround(size, rng, fixed, k) : placeStars(size, rng);
    if (!solution) continue;
    if (fixed && !fixedStarsLocked(size, fixed, solution)) continue;
    const regions = growRegions(size, solution, rng, fixed, k);
    if (!regions) continue;
    if (!makeUnique(size, regions, solution, rng, k)) continue;
    const logic = solveLogically({ size, regions });
    if (!logic.solved || logic.hardest === 0) continue;
    const rated = difficultyOf(logic.hardest);
    if (difficulty && rated !== difficulty) continue;
    return { size, regions, solution, seed, technique: logic.hardest, difficulty: rated, effort: logic.effort };
  }
  return null;
}

/** A random puzzle of the given size (and difficulty, if given). */
export function generatePuzzle(size: number, seed: number, difficulty?: Difficulty): GeneratedPuzzle {
  return generate({ size, seed, difficulty })!;
}

/** Validates a fixed-region map and returns how many fixed regions it has. */
function fixedRegionCount(size: number, fixed: readonly number[]): number {
  if (fixed.length !== size * size) throw new RangeError('fixed must have size*size entries');
  const k = Math.max(-1, ...fixed) + 1;
  if (k > size) throw new RangeError('more fixed regions than the board has regions');
  for (let g = 0; g < k; g++) {
    const cells = fixed.flatMap((v, i) => (v === g ? [i] : []));
    if (cells.length === 0) throw new RangeError(`fixed region ${g} is empty`);
    const seen = new Set([cells[0]]);
    const stack = [cells[0]];
    while (stack.length) {
      for (const nb of orthogonalCells(size, stack.pop()!)) {
        if (fixed[nb] === g && !seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    if (seen.size !== cells.length) throw new RangeError(`fixed region ${g} is not connected`);
  }
  return k;
}

function placeStars(size: number, rng: Rng): Solution {
  const cols: number[] = [];
  const used = new Array<boolean>(size).fill(false);
  const place = (row: number): boolean => {
    if (row === size) return true;
    for (const c of shuffle(rng, [...Array(size).keys()])) {
      if (used[c] || (row > 0 && Math.abs(cols[row - 1] - c) <= 1)) continue;
      used[c] = true;
      cols.push(c);
      if (place(row + 1)) return true;
      cols.pop();
      used[c] = false;
    }
    return false;
  };
  place(0);
  return cols;
}

/**
 * Like placeStars, but every fixed region gets exactly one star, and every pocket of free cells
 * (cut off from the rest by fixed regions) gets at least one, so a region can grow there.
 * Rows that contain fixed cells are filled first, since they're the most constrained, and a
 * branch is abandoned as soon as some fixed region can no longer get a star.
 * Returns null if no placement turns up within a search budget.
 */
function placeStarsAround(size: number, rng: Rng, fixed: readonly number[], k: number): Solution | null {
  const pocket = freePockets(size, fixed);
  const pocketCount = Math.max(-1, ...pocket) + 1;
  const freeStars = size - k;
  if (pocketCount > freeStars) return null;

  const rows = [...Array(size).keys()];
  const hasFixed = (r: number) => rows.some((c) => fixed[r * size + c] >= 0);
  const order = [...shuffle(rng, rows.filter(hasFixed)), ...shuffle(rng, rows.filter((r) => !hasFixed(r)))];

  const col = new Array<number>(size).fill(-1);
  const usedCol = new Array<boolean>(size).fill(false);
  const fixedHit = new Array<boolean>(k).fill(false);
  const pocketHit = new Array<number>(pocketCount).fill(0);
  let freePlaced = 0;
  let budget = 20000;

  const fits = (r: number, c: number) =>
    !usedCol[c] &&
    !(r > 0 && col[r - 1] >= 0 && Math.abs(col[r - 1] - c) <= 1) &&
    !(r < size - 1 && col[r + 1] >= 0 && Math.abs(col[r + 1] - c) <= 1);

  /** Every fixed region without a star still has a cell it could use in an open row. */
  const fixedStillReachable = (from: number) => {
    for (let g = 0; g < k; g++) {
      if (fixedHit[g]) continue;
      let ok = false;
      for (let i = from; i < size && !ok; i++) {
        const r = order[i];
        for (let c = 0; c < size && !ok; c++) ok = fixed[r * size + c] === g && fits(r, c);
      }
      if (!ok) return false;
    }
    return true;
  };

  const place = (i: number): boolean => {
    if (--budget < 0) return false;
    if (i === size) return fixedHit.every(Boolean) && pocketHit.every((n) => n > 0);
    const r = order[i];
    for (const c of shuffle(rng, rows)) {
      if (!fits(r, c)) continue;
      const g = fixed[r * size + c];
      if (g >= 0 ? fixedHit[g] : freePlaced >= freeStars) continue;
      col[r] = c;
      usedCol[c] = true;
      if (g >= 0) fixedHit[g] = true;
      else {
        freePlaced++;
        pocketHit[pocket[r * size + c]]++;
      }
      if (fixedStillReachable(i + 1) && place(i + 1)) return true;
      if (g >= 0) fixedHit[g] = false;
      else {
        freePlaced--;
        pocketHit[pocket[r * size + c]]--;
      }
      usedCol[c] = false;
      col[r] = -1;
    }
    return false;
  };
  return place(0) ? col : null;
}

/**
 * Whether the fixed regions' stars are the only way to fill their rows, given the other stars.
 * If they could be rearranged (same rows and columns, one per fixed region, none touching),
 * that rearrangement is a second solution that only moves stars inside fixed regions, which
 * makeUnique isn't allowed to reshape. Catching it here skips the expensive steps.
 */
function fixedStarsLocked(size: number, fixed: readonly number[], solution: Solution): boolean {
  // Rows holding a fixed region's star, top to bottom, and the columns those stars use.
  const rows = solution.flatMap((c, r) => (fixed[r * size + c] >= 0 ? [r] : []));
  const isFixedRow = new Set(rows);
  const cols = rows.map((r) => solution[r]);
  const usedCol = new Array<boolean>(cols.length).fill(false);
  const hit = new Set<number>();
  const chosen = [...solution];
  let found = 0;
  const assign = (i: number): boolean => {
    if (i === rows.length) return ++found > 1;
    const r = rows[i];
    for (let j = 0; j < cols.length; j++) {
      const c = cols[j];
      const g = fixed[r * size + c];
      if (usedCol[j] || g < 0 || hit.has(g)) continue;
      // The row above is already final. The row below is final too, unless it's a fixed row
      // still to be assigned (it checks against this one when its turn comes).
      if (r > 0 && Math.abs(chosen[r - 1] - c) <= 1) continue;
      if (r < size - 1 && !isFixedRow.has(r + 1) && Math.abs(chosen[r + 1] - c) <= 1) continue;
      usedCol[j] = true;
      hit.add(g);
      const prev = chosen[r];
      chosen[r] = c;
      if (assign(i + 1)) return true;
      chosen[r] = prev;
      hit.delete(g);
      usedCol[j] = false;
    }
    return false;
  };
  assign(0);
  return found === 1;
}

/**
 * Whether any valid star placement gives each fixed region exactly one star (ignoring how the
 * free cells will be divided). An exhaustive search, so it can rule a layout out entirely; it
 * answers true if it runs out of budget before deciding.
 */
export function fixedRegionsFeasible(size: number, fixed: readonly number[]): boolean {
  const k = fixedRegionCount(size, fixed);
  const usedCol = new Array<boolean>(size).fill(false);
  const hit = new Array<boolean>(k).fill(false);
  let done = 0;
  let budget = 2_000_000;
  const place = (row: number, prev: number): boolean => {
    if (--budget < 0) return true;
    if (row === size) return done === k;
    for (let c = 0; c < size; c++) {
      if (usedCol[c] || (row > 0 && Math.abs(prev - c) <= 1)) continue;
      const g = fixed[row * size + c];
      if (g >= 0 && hit[g]) continue;
      if (k - done - (g >= 0 ? 1 : 0) > size - row - 1) continue;
      usedCol[c] = true;
      if (g >= 0) {
        hit[g] = true;
        done++;
      }
      if (place(row + 1, c)) return true;
      if (g >= 0) {
        hit[g] = false;
        done--;
      }
      usedCol[c] = false;
    }
    return false;
  };
  return place(0, -1);
}

/** Labels each free cell with its connected pocket of free cells (-1 for fixed cells). */
function freePockets(size: number, fixed: readonly number[]): number[] {
  const pocket = fixed.map(() => -1);
  let next = 0;
  for (let i = 0; i < fixed.length; i++) {
    if (fixed[i] !== -1 || pocket[i] !== -1) continue;
    pocket[i] = next;
    const stack = [i];
    while (stack.length) {
      for (const nb of orthogonalCells(size, stack.pop()!)) {
        if (fixed[nb] === -1 && pocket[nb] === -1) {
          pocket[nb] = next;
          stack.push(nb);
        }
      }
    }
    next++;
  }
  return pocket;
}

/**
 * Weighted random flood fill so regions come out in a mix of sizes. Fixed regions keep their
 * ids 0..k-1 and never grow; stars in free cells seed regions k, k+1, … in row order.
 * Returns null if some free cell can't be reached from any seed.
 */
function growRegions(
  size: number,
  solution: Solution,
  rng: Rng,
  fixed: readonly number[] | undefined,
  k: number,
): number[] | null {
  const regions = fixed ? [...fixed] : new Array<number>(size * size).fill(-1);
  const weights = solution.map(() => 0.3 + rng() * rng() * 3);
  let nextId = k;
  solution.forEach((c, r) => {
    const cell = r * size + c;
    if (regions[cell] === -1) regions[cell] = nextId++;
  });
  let remaining = regions.filter((g) => g === -1).length;
  while (remaining > 0) {
    // Collect (cell, region) growth options, then pick one weighted by its region.
    const options: { cell: number; region: number }[] = [];
    let total = 0;
    for (let i = 0; i < regions.length; i++) {
      if (regions[i] !== -1) continue;
      for (const nb of orthogonalCells(size, i)) {
        if (regions[nb] !== -1 && regions[nb] >= k) {
          options.push({ cell: i, region: regions[nb] });
          total += weights[regions[nb]];
        }
      }
    }
    if (options.length === 0) return null;
    let pick = rng() * total;
    let chosen = options[options.length - 1];
    for (const o of options) {
      pick -= weights[o.region];
      if (pick <= 0) {
        chosen = o;
        break;
      }
    }
    if (regions[chosen.cell] === -1) {
      regions[chosen.cell] = chosen.region;
      remaining--;
    }
  }
  return regions;
}

function makeUnique(size: number, regions: number[], solution: Solution, rng: Rng, k: number): boolean {
  const starCells = new Set(solution.map((c, r) => r * size + c));
  const maxSteps = size * size * 2;
  for (let step = 0; step < maxSteps; step++) {
    const solutions = solve({ size, regions }, 2);
    if (solutions.length === 1) return true;
    const other = solutions.find((s) => s.some((c, r) => c !== solution[r]));
    if (!other) return false;

    // Cells the unwanted solution uses but ours doesn't. Moving one into another region gives
    // that region two of the unwanted solution's stars, so the unwanted solution stops working.
    // Fixed regions are never reshaped.
    const candidates = shuffle(
      rng,
      other.map((c, r) => r * size + c).filter((cell) => !starCells.has(cell) && regions[cell] >= k),
    );
    let moved = false;
    for (const cell of candidates) {
      const from = regions[cell];
      const targets = shuffle(
        rng,
        [...new Set(orthogonalCells(size, cell).map((nb) => regions[nb]))].filter((g) => g !== from && g >= k),
      );
      for (const to of targets) {
        regions[cell] = to;
        if (validateRegions({ size, regions })) {
          moved = true;
          break;
        }
        regions[cell] = from;
      }
      if (moved) break;
    }
    if (!moved) return false;
  }
  return false;
}
