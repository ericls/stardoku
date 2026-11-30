import { generatePuzzle, MAX_SIZE, MIN_SIZE } from '../generator';
import { solveLogically, Technique } from '../logic';
import { createRng } from '../rng';
import { bruteForce, FIVE, FIVE_SOLUTION, puzzleFrom, randomRegions } from '../__fixtures__/puzzles';

const starsOf = (size: number, solution: number[]) => solution.map((c, r) => r * size + c).sort((a, b) => a - b);

describe('solveLogically', () => {
  it('solves the fixture by deduction', () => {
    const r = solveLogically(FIVE);
    expect(r.solved).toBe(true);
    expect([...r.stars].sort((a, b) => a - b)).toEqual(starsOf(5, FIVE_SOLUTION));
    expect(r.open).toEqual([]);
    expect(r.hardest).toBeGreaterThanOrEqual(Technique.Single);
  });

  it('cannot finish a puzzle with several solutions (that would need a guess)', () => {
    const p = puzzleFrom(['AAAAA', 'BBBBB', 'CCCCC', 'DDDDD', 'EEEEE']);
    expect(bruteForce(p).length).toBeGreaterThan(1);
    expect(solveLogically(p).solved).toBe(false);
  });

  it('stops without throwing when there is no solution', () => {
    const p = puzzleFrom(['AAAAA', 'AAAAA', 'BBCCC', 'DDEEE', 'DDEEE']);
    expect(solveLogically(p).solved).toBe(false);
  });

  it('is sound: never rules out a cell that some solution uses', () => {
    const rng = createRng(2024);
    let checked = 0;
    for (let t = 0; t < 400; t++) {
      const size = 5 + (t % 3);
      const p = { size, regions: randomRegions(size, rng) };
      const solutions = bruteForce(p);
      if (solutions.length === 0) continue;
      checked++;
      const r = solveLogically(p);
      const alive = new Set([...r.stars, ...r.open]);
      for (const s of solutions) for (const cell of starsOf(size, s)) expect(alive.has(cell)).toBe(true);
      if (r.solved) {
        // Finishing by deduction proves uniqueness.
        expect(solutions).toHaveLength(1);
        expect([...r.stars].sort((a, b) => a - b)).toEqual(starsOf(size, solutions[0]));
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('uses every technique somewhere across generated puzzles', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 60 && seen.size < 4; seed++) seen.add(solveLogically(generatePuzzle(9, seed)).hardest);
    expect([...seen].sort()).toEqual([
      Technique.Single,
      Technique.Confinement,
      Technique.WouldEmptyGroup,
      Technique.GroupConfinement,
    ]);
  });
});

describe('generated puzzles need no guessing', () => {
  for (let size = MIN_SIZE; size <= MAX_SIZE; size++) {
    it(`${size}×${size}: solvable by deduction, with the intended solution`, () => {
      for (let seed = 1; seed <= 12; seed++) {
        const p = generatePuzzle(size, seed * 104729);
        const r = solveLogically(p);
        expect(r.solved).toBe(true);
        expect([...r.stars].sort((a, b) => a - b)).toEqual(starsOf(size, p.solution));
        expect(p.technique).toBe(r.hardest);
      }
    });
  }
});
