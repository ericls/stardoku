import { colOf, Puzzle, rowOf, touchingCells } from './board';
import { unitsOf } from './rules';

/**
 * Deductions a person can make without guessing, from simplest to hardest. The logic solver
 * always uses the simplest one that makes progress, so the hardest one it needed is a fair
 * measure of how hard the puzzle is.
 */
export const Technique = {
  /** A row, column or region has one open cell left: the star goes there. */
  Single: 1,
  /** One group's open cells all lie in a single line or region, so that line/region is claimed. */
  Confinement: 2,
  /** A star in this cell would rule out every open cell of some row, column or region. */
  WouldEmptyGroup: 3,
  /** k groups' open cells all lie within k lines/regions, so those are claimed (k ≥ 2). */
  GroupConfinement: 4,
} as const;
// eslint-disable-next-line @typescript-eslint/no-redeclare -- value + type pair, used like an enum
export type Technique = (typeof Technique)[keyof typeof Technique];

export interface LogicResult {
  /** True when deduction alone placed every star. That also proves the solution is unique. */
  solved: boolean;
  /** Placed stars, as cell indices. */
  stars: number[];
  /** Cells still open when the solver stopped (empty when solved). */
  open: number[];
  /** The hardest technique needed, or 0 if none was. */
  hardest: Technique | 0;
  /** How many deduction steps used each technique (index = Technique value). */
  steps: number[];
  /**
   * Rough amount of thinking the puzzle takes: steps weighted by how hard their technique is.
   * Used to order puzzles of the same difficulty from gentler to tougher.
   */
  effort: number;
}

/** Weight of one step of each technique in `effort` (index = Technique value). */
const EFFORT_WEIGHTS = [0, 0, 1, 2, 4];

/**
 * Solves by deduction only: it never places a star it can't prove, and never backtracks. Every
 * step is sound, so it never rules out a cell that some solution uses.
 */
export function solveLogically(puzzle: Puzzle): LogicResult {
  const { size } = puzzle;
  const cellCount = size * size;
  const units = unitsOf(puzzle); // rows 0..n-1, columns n..2n-1, regions 2n..3n-1
  const unitsOfCell = Array.from({ length: cellCount }, (_, i) => [
    rowOf(size, i),
    size + colOf(size, i),
    size * 2 + puzzle.regions[i],
  ]);
  const blockedBy = Array.from({ length: cellCount }, (_, i) => {
    const set = new Set<number>(touchingCells(size, i));
    for (const u of unitsOfCell[i]) for (const j of units[u]) set.add(j);
    set.delete(i);
    return set;
  });

  const open = new Array<boolean>(cellCount).fill(true);
  const filled = new Array<boolean>(units.length).fill(false);
  const stars: number[] = [];
  let hardest: Technique | 0 = 0;
  const stepCounts = [0, 0, 0, 0, 0];

  const place = (cell: number) => {
    stars.push(cell);
    open[cell] = false;
    for (const j of blockedBy[cell]) open[j] = false;
    for (const u of unitsOfCell[cell]) filled[u] = true;
  };
  const openIn = (u: number) => units[u].filter((i) => open[i]);

  /** Rule 1: a group with exactly one open cell. */
  const single = (): boolean => {
    for (let u = 0; u < units.length; u++) {
      if (filled[u]) continue;
      const cells = openIn(u);
      if (cells.length === 1) {
        place(cells[0]);
        return true;
      }
    }
    return false;
  };

  /**
   * Rules 2 and 4: for groups of one kind (A) and another (B), if k unfilled A-groups have all
   * their open cells inside k B-groups, those B-groups' stars must come from these A-groups, so
   * every other open cell in those B-groups is ruled out.
   */
  const confinement = (maxK: number, minK: number): boolean => {
    let progress = false;
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        if (a === b) continue;
        const aUnits: number[] = [];
        const bMask: number[] = [];
        for (let k = 0; k < size; k++) {
          const u = a * size + k;
          if (filled[u]) continue;
          let mask = 0;
          for (const i of openIn(u)) mask |= 1 << (unitsOfCell[i][b] - b * size);
          aUnits.push(u);
          bMask.push(mask);
        }
        const m = aUnits.length;
        // Every subset of the unfilled A-groups (at most 2^11), OR-ing their B-masks incrementally.
        const union = new Array<number>(1 << m).fill(0);
        for (let s = 1; s < 1 << m; s++) {
          const low = s & -s;
          union[s] = union[s ^ low] | bMask[31 - Math.clz32(low)];
          const k = popcount(s);
          if (k < minK || k > maxK || k === m || popcount(union[s]) !== k) continue;
          const inSubset = new Set<number>();
          for (let t = 0; t < m; t++) if (s & (1 << t)) inSubset.add(aUnits[t]);
          for (let t = 0; t < size; t++) {
            if (!(union[s] & (1 << t))) continue;
            for (const i of units[b * size + t]) {
              if (open[i] && !inSubset.has(unitsOfCell[i][a])) {
                open[i] = false;
                progress = true;
              }
            }
          }
          if (progress) return true;
        }
      }
    }
    return progress;
  };

  /** Rule 3: rule out a cell whose star would leave some unfilled group with no open cell. */
  const wouldEmptyGroup = (): boolean => {
    for (let c = 0; c < cellCount; c++) {
      if (!open[c]) continue;
      const blocked = blockedBy[c];
      for (let u = 0; u < units.length; u++) {
        if (filled[u] || unitsOfCell[c].includes(u)) continue;
        if (units[u].every((i) => !open[i] || blocked.has(i))) {
          open[c] = false;
          return true;
        }
      }
    }
    return false;
  };

  const techniques: [Technique, () => boolean][] = [
    [Technique.Single, single],
    [Technique.Confinement, () => confinement(1, 1)],
    [Technique.WouldEmptyGroup, wouldEmptyGroup],
    [Technique.GroupConfinement, () => confinement(size, 2)],
  ];

  while (stars.length < size) {
    // A group with no open cell and no star means the puzzle has no solution.
    if (units.some((cells, u) => !filled[u] && !cells.some((i) => open[i]))) break;
    let progressed = false;
    for (const [technique, step] of techniques) {
      if (step()) {
        if (technique > hardest) hardest = technique;
        stepCounts[technique]++;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }

  const solved = stars.length === size;
  return {
    solved,
    stars,
    open: solved ? [] : open.flatMap((o, i) => (o ? [i] : [])),
    hardest,
    steps: stepCounts,
    effort: stepCounts.reduce((sum, n, t) => sum + n * EFFORT_WEIGHTS[t], 0),
  };
}

function popcount(x: number): number {
  let n = 0;
  while (x) {
    x &= x - 1;
    n++;
  }
  return n;
}
