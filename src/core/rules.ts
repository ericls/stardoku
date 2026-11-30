import { colOf, isX, Mark, Marks, Puzzle, rowOf, touchingCells } from './board';

export interface Analysis {
  /** Stars that break a rule (shared row/column/region, or touching another star). */
  readonly conflictStars: readonly boolean[];
  /** Cells to highlight: lines/regions holding 2+ stars, touching pairs, and lines/regions fully crossed out. */
  readonly conflictCells: readonly boolean[];
  /**
   * Number of distinct rule violations. It goes up when a move creates a new conflict,
   * which is what triggers the conflict haptic.
   */
  readonly violationCount: number;
  readonly starCount: number;
  readonly solved: boolean;
}

type Unit = readonly number[];

const unitCache = new Map<string, Unit[]>();

/** Rows, then columns, then regions: every group that needs exactly one star. */
export function unitsOf(puzzle: Puzzle): Unit[] {
  const key = `${puzzle.size}:${puzzle.regions.join(',')}`;
  const cached = unitCache.get(key);
  if (cached) return cached;
  const { size, regions } = puzzle;
  const units: number[][] = Array.from({ length: size * 3 }, () => []);
  for (let i = 0; i < size * size; i++) {
    units[rowOf(size, i)].push(i);
    units[size + colOf(size, i)].push(i);
    units[size * 2 + regions[i]].push(i);
  }
  if (unitCache.size > 64) unitCache.clear();
  unitCache.set(key, units);
  return units;
}

export function analyze(puzzle: Puzzle, marks: Marks): Analysis {
  const { size } = puzzle;
  const cellCount = size * size;
  const conflictStars = new Array<boolean>(cellCount).fill(false);
  const conflictCells = new Array<boolean>(cellCount).fill(false);
  let violationCount = 0;
  let starCount = 0;

  for (const unit of unitsOf(puzzle)) {
    let stars = 0;
    let crossed = 0;
    for (const i of unit) {
      if (marks[i] === Mark.Star) stars++;
      else if (isX(marks[i])) crossed++;
    }
    if (stars > 1) {
      violationCount += stars - 1;
      for (const i of unit) {
        conflictCells[i] = true;
        if (marks[i] === Mark.Star) conflictStars[i] = true;
      }
    } else if (crossed === unit.length) {
      // Every cell is ruled out, so this group can no longer hold its star.
      violationCount++;
      for (const i of unit) conflictCells[i] = true;
    }
  }

  for (let i = 0; i < cellCount; i++) {
    if (marks[i] !== Mark.Star) continue;
    starCount++;
    for (const j of touchingCells(size, i)) {
      if (marks[j] !== Mark.Star) continue;
      conflictStars[i] = conflictStars[j] = true;
      conflictCells[i] = conflictCells[j] = true;
      // Each touching pair is seen from both ends; count it once.
      if (j > i) violationCount++;
    }
  }

  return {
    conflictStars,
    conflictCells,
    violationCount,
    starCount,
    solved: starCount === size && violationCount === 0,
  };
}

/** Converts a solution (column of the star in each row) to marks. */
export function solutionToMarks(size: number, columns: readonly number[]): Mark[] {
  const marks = new Array<Mark>(size * size).fill(Mark.Empty);
  columns.forEach((c, r) => {
    marks[r * size + c] = Mark.Star;
  });
  return marks;
}
