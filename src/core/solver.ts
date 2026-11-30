import { colOf, Puzzle, rowOf, touchingCells } from './board';
import { unitsOf } from './rules';

/** A solution: `solution[row]` is the column of that row's star. */
export type Solution = number[];

/**
 * Finds up to `limit` solutions with exact-cover-style search. At each step it branches on the
 * row, column or region with the fewest remaining candidate cells. Each solution has exactly one
 * star in that group, so the branches never overlap and counting is exact.
 */
export function solve(puzzle: Puzzle, limit = 2): Solution[] {
  const { size } = puzzle;
  const cellCount = size * size;
  const units = unitsOf(puzzle);
  const unitsOfCell: number[][] = Array.from({ length: cellCount }, (_, i) => [
    rowOf(size, i),
    size + colOf(size, i),
    size * 2 + puzzle.regions[i],
  ]);
  const blockedBy: number[][] = Array.from({ length: cellCount }, (_, i) => {
    const set = new Set<number>(touchingCells(size, i));
    for (const u of unitsOfCell[i]) for (const j of units[u]) set.add(j);
    set.delete(i);
    return [...set];
  });

  const open = new Array<boolean>(cellCount).fill(true);
  const openCount = units.map((u) => u.length);
  const filled = new Array<boolean>(units.length).fill(false);
  const stars: number[] = [];
  const solutions: Solution[] = [];

  const close = (i: number, trail: number[]) => {
    if (!open[i]) return;
    open[i] = false;
    for (const u of unitsOfCell[i]) openCount[u]--;
    trail.push(i);
  };
  const reopen = (trail: number[]) => {
    for (const i of trail) {
      open[i] = true;
      for (const u of unitsOfCell[i]) openCount[u]++;
    }
  };

  const search = (): boolean => {
    if (stars.length === size) {
      const sol = new Array<number>(size);
      for (const q of stars) sol[rowOf(size, q)] = colOf(size, q);
      solutions.push(sol);
      return solutions.length >= limit;
    }
    let best = -1;
    for (let u = 0; u < units.length; u++) {
      if (filled[u]) continue;
      if (openCount[u] === 0) return false;
      if (best === -1 || openCount[u] < openCount[best]) best = u;
    }
    for (const cell of units[best]) {
      if (!open[cell]) continue;
      const trail: number[] = [];
      close(cell, trail);
      for (const j of blockedBy[cell]) close(j, trail);
      for (const u of unitsOfCell[cell]) filled[u] = true;
      stars.push(cell);
      const done = search();
      stars.pop();
      for (const u of unitsOfCell[cell]) filled[u] = false;
      reopen(trail);
      if (done) return true;
    }
    return false;
  };

  search();
  return solutions;
}

export function countSolutions(puzzle: Puzzle, limit = 2): number {
  return solve(puzzle, limit).length;
}
