import { orthogonalCells, Puzzle, validateRegions } from './board';
import { Difficulty, difficultyOf } from './difficulty';
import { solveLogically, Technique } from './logic';
import { createRng, Rng, shuffle } from './rng';
import { Solution, solve } from './solver';

export const MIN_SIZE = 5;
export const MAX_SIZE = 11;

export interface GeneratedPuzzle extends Puzzle {
  readonly solution: Solution;
  readonly seed: number;
  /** The hardest deduction needed to solve it; no guessing is ever needed. */
  readonly technique: Technique;
  readonly difficulty: Difficulty;
}

/**
 * Builds a puzzle with exactly one solution that can be reached by deduction alone:
 * 1. place N non-touching stars, one per row and column;
 * 2. grow one region outward from each star;
 * 3. while the solver finds a second solution, move a cell that the other solution relies on
 *    into a neighbouring region, which breaks that solution while keeping the intended one;
 * 4. keep the puzzle only if the logic solver finishes it without guessing (most do), and, when
 *    a difficulty is requested, only if its hardest deduction matches it.
 * Otherwise start again with fresh regions. Every difficulty occurs at every size (the rarest,
 * hard 5×5, about 2% of the time), so this terminates quickly.
 */
export function generatePuzzle(size: number, seed: number, difficulty?: Difficulty): GeneratedPuzzle {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new RangeError(`size must be an integer in [${MIN_SIZE}, ${MAX_SIZE}]`);
  }
  const rng = createRng(seed);
  for (;;) {
    const solution = placeStars(size, rng);
    const regions = growRegions(size, solution, rng);
    if (!makeUnique(size, regions, solution, rng)) continue;
    const logic = solveLogically({ size, regions });
    if (!logic.solved || logic.hardest === 0) continue;
    const rated = difficultyOf(logic.hardest);
    if (difficulty && rated !== difficulty) continue;
    return { size, regions, solution, seed, technique: logic.hardest, difficulty: rated };
  }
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

/** Weighted random flood fill so regions come out in a mix of sizes. */
function growRegions(size: number, solution: Solution, rng: Rng): number[] {
  const regions = new Array<number>(size * size).fill(-1);
  const weights = solution.map(() => 0.3 + rng() * rng() * 3);
  solution.forEach((c, r) => {
    regions[r * size + c] = r;
  });
  let remaining = size * size - size;
  while (remaining > 0) {
    // Collect (cell, region) growth options, then pick one weighted by its region.
    const options: { cell: number; region: number }[] = [];
    let total = 0;
    for (let i = 0; i < regions.length; i++) {
      if (regions[i] !== -1) continue;
      for (const nb of orthogonalCells(size, i)) {
        if (regions[nb] !== -1) {
          options.push({ cell: i, region: regions[nb] });
          total += weights[regions[nb]];
        }
      }
    }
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

function makeUnique(size: number, regions: number[], solution: Solution, rng: Rng): boolean {
  const starCells = new Set(solution.map((c, r) => r * size + c));
  const maxSteps = size * size * 2;
  for (let step = 0; step < maxSteps; step++) {
    const solutions = solve({ size, regions }, 2);
    if (solutions.length === 1) return true;
    const other = solutions.find((s) => s.some((c, r) => c !== solution[r]));
    if (!other) return false;

    // Cells the unwanted solution uses but ours doesn't. Moving one into another region gives
    // that region two of the unwanted solution's stars, so the unwanted solution stops working.
    const candidates = shuffle(
      rng,
      other.map((c, r) => r * size + c).filter((cell) => !starCells.has(cell)),
    );
    let moved = false;
    for (const cell of candidates) {
      const from = regions[cell];
      const targets = shuffle(
        rng,
        [...new Set(orthogonalCells(size, cell).map((nb) => regions[nb]))].filter((g) => g !== from),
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
