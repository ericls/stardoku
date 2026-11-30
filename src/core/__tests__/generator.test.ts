import { validateRegions } from '../board';
import { generatePuzzle, MAX_SIZE, MIN_SIZE } from '../generator';
import { DIFFICULTIES, difficultyOf } from '../difficulty';
import { levelSeed, puzzleForLevel } from '../levels';
import { solveLogically, Technique } from '../logic';
import { analyze, solutionToMarks } from '../rules';
import { solve } from '../solver';
import { bruteForce } from '../__fixtures__/puzzles';

describe('generatePuzzle', () => {
  for (let size = MIN_SIZE; size <= MAX_SIZE; size++) {
    it(`makes valid ${size}×${size} puzzles with exactly one solution`, () => {
      for (let seed = 1; seed <= 6; seed++) {
        const p = generatePuzzle(size, seed * 7919);
        expect(validateRegions(p)).toBe(true);
        const solutions = solve(p, 2);
        expect(solutions).toEqual([p.solution]);
        expect(analyze(p, solutionToMarks(size, p.solution)).solved).toBe(true);
      }
    });
  }

  it('agrees with brute force on uniqueness for small sizes', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const p = generatePuzzle(6, seed);
      expect(bruteForce(p)).toEqual([p.solution]);
    }
  });

  it('is deterministic for a seed', () => {
    expect(generatePuzzle(8, 123)).toEqual(generatePuzzle(8, 123));
    expect(generatePuzzle(8, 123).regions).not.toEqual(generatePuzzle(8, 124).regions);
  });

  it('rejects unsupported sizes', () => {
    expect(() => generatePuzzle(MIN_SIZE - 1, 1)).toThrow(RangeError);
    expect(() => generatePuzzle(MAX_SIZE + 1, 1)).toThrow(RangeError);
    expect(() => generatePuzzle(7.5, 1)).toThrow(RangeError);
  });

  it('generates fast enough to run on-device', () => {
    for (const size of [8, 9, 10]) {
      const start = Date.now();
      for (let seed = 100; seed < 105; seed++) generatePuzzle(size, seed);
      // 5 puzzles; well under a second each even on slow hardware once Hermes JIT-less overhead is added.
      expect((Date.now() - start) / 5).toBeLessThan(250);
    }
  });
});

describe('difficulty', () => {
  it('rates techniques into easy / medium / hard', () => {
    expect(difficultyOf(Technique.Single)).toBe('easy');
    expect(difficultyOf(Technique.Confinement)).toBe('easy');
    expect(difficultyOf(Technique.WouldEmptyGroup)).toBe('medium');
    expect(difficultyOf(Technique.GroupConfinement)).toBe('hard');
  });

  for (const difficulty of DIFFICULTIES) {
    it(`generates ${difficulty} puzzles at every size, rated correctly`, () => {
      for (let size = MIN_SIZE; size <= MAX_SIZE; size++) {
        for (let seed = 1; seed <= 2; seed++) {
          const p = generatePuzzle(size, seed * 6151 + size, difficulty);
          expect(p.difficulty).toBe(difficulty);
          const r = solveLogically(p);
          expect(r.solved).toBe(true);
          expect(difficultyOf(r.hardest as Technique)).toBe(difficulty);
        }
      }
    });
  }
});

describe('levels', () => {
  it('maps each (difficulty, size, level) to a stable, distinct puzzle', () => {
    expect(levelSeed('easy', 8, 1)).toBe(levelSeed('easy', 8, 1));
    expect(levelSeed('easy', 8, 1)).not.toBe(levelSeed('easy', 8, 2));
    expect(levelSeed('easy', 8, 1)).not.toBe(levelSeed('easy', 9, 1));
    expect(levelSeed('easy', 8, 1)).not.toBe(levelSeed('hard', 8, 1));
    expect(puzzleForLevel('medium', 7, 3)).toBe(puzzleForLevel('medium', 7, 3));
    expect(puzzleForLevel('hard', 7, 3).difficulty).toBe('hard');
  });
});
