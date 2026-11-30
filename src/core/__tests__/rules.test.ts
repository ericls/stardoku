import { emptyMarks, Mark } from '../board';
import { analyze, solutionToMarks } from '../rules';
import { FIVE, FIVE_SOLUTION } from '../__fixtures__/puzzles';

function marksWith(entries: [number, Mark][]): Mark[] {
  const marks = emptyMarks(5);
  for (const [i, m] of entries) marks[i] = m;
  return marks;
}

describe('analyze', () => {
  it('reports an empty board as unsolved with no conflicts', () => {
    const a = analyze(FIVE, emptyMarks(5));
    expect(a.solved).toBe(false);
    expect(a.violationCount).toBe(0);
    expect(a.starCount).toBe(0);
    expect(a.conflictCells.some(Boolean)).toBe(false);
  });

  it('recognises the solution', () => {
    const a = analyze(FIVE, solutionToMarks(5, FIVE_SOLUTION));
    expect(a.solved).toBe(true);
    expect(a.violationCount).toBe(0);
  });

  it('still counts as solved when the other cells hold Xs', () => {
    const marks = solutionToMarks(5, FIVE_SOLUTION).map((m) => (m === Mark.Empty ? Mark.X : m));
    expect(analyze(FIVE, marks).solved).toBe(true);
  });

  it('flags two stars in a row and highlights the row', () => {
    const a = analyze(FIVE, marksWith([[0, Mark.Star], [3, Mark.Star]]));
    expect(a.conflictStars[0]).toBe(true);
    expect(a.conflictStars[3]).toBe(true);
    expect([0, 1, 2, 3, 4].every((i) => a.conflictCells[i])).toBe(true);
    expect(a.conflictCells[5]).toBe(true); // region A also has both stars
    expect(a.solved).toBe(false);
  });

  it('flags two stars in a column', () => {
    const a = analyze(FIVE, marksWith([[2, Mark.Star], [22, Mark.Star]]));
    expect(a.conflictStars[2]).toBe(true);
    expect(a.conflictStars[22]).toBe(true);
    expect(a.violationCount).toBe(1);
  });

  it('flags stars that touch diagonally, and nothing else', () => {
    // (2,2) is region D and (3,3) is region C: different rows, columns and regions.
    const a = analyze(FIVE, marksWith([[12, Mark.Star], [18, Mark.Star]]));
    expect(a.conflictStars[12]).toBe(true);
    expect(a.conflictStars[18]).toBe(true);
    expect(a.violationCount).toBe(1);
    expect(a.conflictCells.filter(Boolean)).toHaveLength(2);
  });

  it('flags a line that has been fully crossed out', () => {
    const a = analyze(FIVE, marksWith([0, 1, 2, 3, 4].map((i) => [i, Mark.X] as [number, Mark])));
    // Row 0 and region A (which is row 0 plus two cells) — only row 0 is fully crossed.
    expect(a.violationCount).toBe(1);
    expect([0, 1, 2, 3, 4].every((i) => a.conflictCells[i])).toBe(true);
    expect(a.conflictStars.some(Boolean)).toBe(false);
  });

  it('treats auto-X like X', () => {
    const a = analyze(FIVE, marksWith([20, 21, 22].map((i) => [i, Mark.AutoX] as [number, Mark])));
    expect(a.violationCount).toBe(0);
    const full = analyze(FIVE, marksWith([23, 24].map((i) => [i, Mark.AutoX] as [number, Mark])));
    expect(full.violationCount).toBe(1); // region E is exactly those two cells
  });

  it('counts violations so that adding a conflict increases the count', () => {
    const one = analyze(FIVE, marksWith([[0, Mark.Star], [3, Mark.Star]]));
    const two = analyze(FIVE, marksWith([[0, Mark.Star], [3, Mark.Star], [9, Mark.Star]]));
    expect(two.violationCount).toBeGreaterThan(one.violationCount);
  });
});
