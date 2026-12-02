import { emptyMarks, isX, Mark, SolvedPuzzle } from '../board';
import { INITIAL_INVENTORY, itemsLeftInGame, parseInventory, pickReveal, spendItem, STARTING_ITEMS } from '../items';
import { EMPTY_STATS, withItemUsed } from '../stats';
import { FIVE, FIVE_SOLUTION } from '../__fixtures__/puzzles';

const PUZZLE: SolvedPuzzle = { ...FIVE, solution: FIVE_SOLUTION };
const solutionCells = new Set(FIVE_SOLUTION.map((c, r) => r * 5 + c));
const none = emptyMarks(5);

/** Every cell `pickReveal` can return, by sweeping the random source. */
function choices(item: 'starReveal' | 'crossOut', marks = none, locked = none): Set<number | null> {
  const out = new Set<number | null>();
  for (let k = 0; k < 100; k++) out.add(pickReveal(item, PUZZLE, marks, locked, () => k / 100));
  return out;
}

describe('inventory', () => {
  it('starts every player with the starting set', () => {
    expect(INITIAL_INVENTORY).toEqual({ starReveal: STARTING_ITEMS, crossOut: STARTING_ITEMS });
    expect(STARTING_ITEMS).toBe(3);
  });

  it('spends one at a time and never goes below zero', () => {
    const one = spendItem(INITIAL_INVENTORY, 'crossOut');
    expect(one).toEqual({ starReveal: 3, crossOut: 2 });
    expect(spendItem({ starReveal: 0, crossOut: 1 }, 'starReveal')).toBeNull();
  });

  it('gives each game its own full set, minus what that game has used', () => {
    expect(itemsLeftInGame(EMPTY_STATS)).toEqual(INITIAL_INVENTORY);
    let stats = withItemUsed(EMPTY_STATS, 'starReveal');
    for (let k = 0; k < 5; k++) stats = withItemUsed(stats, 'crossOut');
    expect(itemsLeftInGame(stats)).toEqual({ starReveal: 2, crossOut: 0 });
  });

  it('reads saved inventories defensively', () => {
    expect(parseInventory(null)).toEqual(INITIAL_INVENTORY);
    expect(parseInventory({ starReveal: 0, crossOut: -4 })).toEqual({ starReveal: 0, crossOut: 0 });
    expect(parseInventory({ starReveal: 1.7, crossOut: 'x' })).toEqual({ starReveal: 1, crossOut: STARTING_ITEMS });
  });
});

describe('pickReveal', () => {
  it('reveals only solution cells for a star, and only non-solution cells for a cross', () => {
    for (const i of choices('starReveal')) expect(solutionCells.has(i!)).toBe(true);
    const crosses = choices('crossOut');
    for (const i of crosses) expect(solutionCells.has(i!)).toBe(false);
    expect(crosses.size).toBeGreaterThan(5);
  });

  it('prefers a star in a row, column and region the board has no star in yet', () => {
    const marks = none.slice();
    marks[0] = Mark.Star; // row 0's correct star; region A covers rows 0–2 on the left
    const picks = choices('starReveal', marks);
    expect(picks.has(0)).toBe(false);
    for (const i of picks) {
      const r = Math.floor(i! / 5);
      expect(r).not.toBe(0);
      expect(FIVE.regions[i!]).not.toBe(FIVE.regions[0]);
    }
  });

  it('prefers crossing out cells the correct stars don’t already rule out', () => {
    const marks = none.slice();
    marks[0] = Mark.Star; // rules out row 0, column 0, region A and the touching cells
    for (const i of choices('crossOut', marks)) {
      expect(Math.floor(i! / 5)).not.toBe(0);
      expect(i! % 5).not.toBe(0);
      expect(FIVE.regions[i!]).not.toBe(FIVE.regions[0]);
    }
  });

  it('skips cells already crossed out or locked, and crosses out a misplaced star last', () => {
    const marks: Mark[] = none.map((_, i) => (solutionCells.has(i) ? Mark.Empty : Mark.X));
    marks[1] = Mark.Star; // wrong star
    expect([...choices('crossOut', marks)]).toEqual([1]);
    const locked = none.map((_, i) => (i === 1 ? Mark.LockedX : Mark.Empty));
    expect([...choices('crossOut', marks.map((m, i) => (i === 1 ? Mark.LockedX : m)), locked)]).toEqual([null]);
  });

  it('has nothing to reveal once every star is placed or every other cell crossed out', () => {
    const solved = none.map((_, i) => (solutionCells.has(i) ? Mark.Star : Mark.Empty));
    expect(pickReveal('starReveal', PUZZLE, solved, none)).toBeNull();
    const crossed = none.map((_, i) => (solutionCells.has(i) ? Mark.Empty : Mark.X));
    expect(crossed.filter(isX).length).toBe(20);
    expect(pickReveal('crossOut', PUZZLE, crossed, none)).toBeNull();
  });
});
