import { countSolutions, solve } from '../solver';
import { bruteForce, FIVE, FIVE_SOLUTION, puzzleFrom, randomRegions } from '../__fixtures__/puzzles';
import { generatePuzzle } from '../generator';
import { createRng } from '../rng';

const sortSolutions = (s: number[][]) => s.map((x) => x.join(',')).sort();

describe('solve', () => {
  it('finds the unique solution of the fixture, agreeing with brute force', () => {
    expect(bruteForce(FIVE)).toEqual([FIVE_SOLUTION]);
    expect(solve(FIVE, 10)).toEqual([FIVE_SOLUTION]);
  });

  it('reports no solution when none exists', () => {
    // Rows 0 and 1 are both entirely region A, which can only hold one star.
    const p = puzzleFrom(['AAAAA', 'AAAAA', 'BBCCC', 'DDEEE', 'DDEEE']);
    expect(bruteForce(p)).toEqual([]);
    expect(solve(p, 10)).toEqual([]);
  });

  it('respects the limit', () => {
    const rows = puzzleFrom(['AAAAA', 'BBBBB', 'CCCCC', 'DDDDD', 'EEEEE']);
    expect(bruteForce(rows).length).toBeGreaterThan(2);
    expect(solve(rows, 2)).toHaveLength(2);
    expect(countSolutions(rows, 1)).toBe(1);
  });

  it('matches brute force on random region maps', () => {
    const rng = createRng(42);
    for (let t = 0; t < 40; t++) {
      const size = 5 + (t % 3);
      // Random (often unsolvable or ambiguous) maps: region = random growth from random seeds.
      const regions = randomRegions(size, rng);
      const p = { size, regions };
      expect(sortSolutions(solve(p, 1000))).toEqual(sortSolutions(bruteForce(p)));
    }
  });

  it('solves large generated puzzles quickly', () => {
    const p = generatePuzzle(11, 7);
    const start = Date.now();
    expect(countSolutions(p, 2)).toBe(1);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
