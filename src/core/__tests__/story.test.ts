import { orthogonalCells } from '../board';
import { fixedRegionsFeasible, generate } from '../generator';
import { GLYPH_HEIGHT, numberBoard, numberLayouts, starBoard } from '../glyphs';
import { LEVELS_PER_CHAPTER, STORY_LEVELS, storyPlan } from '../storyPlan';

function connected(size: number, fixed: number[], g: number): boolean {
  const cells = fixed.flatMap((v, i) => (v === g ? [i] : []));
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
  return seen.size === cells.length;
}

describe('number boards', () => {
  it('lays out every milestone number that fits, as connected regions with at most one per glyph row', () => {
    for (let n = 10; n <= 200; n += 10) {
      for (const size of [7, 8, 9, 10, 11]) {
        for (const b of numberLayouts(n, size)) {
          const k = Math.max(...b.fixed) + 1;
          expect(k).toBeLessThanOrEqual(GLYPH_HEIGHT);
          expect(b.strokes).toEqual([...Array(String(n).length).keys()]);
          for (let g = 0; g < k; g++) expect(connected(size, b.fixed, g)).toBe(true);
        }
      }
    }
  });

  it('turns the inside of a 0 into its own region', () => {
    const b = numberBoard(10, 7)!;
    expect(Math.max(...b.fixed) + 1).toBe(3); // "1", "0", and the hole
  });

  it('rejects numbers that need more regions than the glyph has rows', () => {
    // 180: three digits, two holes in the 8 and one in the 0.
    expect(numberLayouts(180, 11)).toEqual([]);
  });

  it('draws a star as one connected region', () => {
    const b = starBoard(9)!;
    expect(new Set(b.fixed.filter((v) => v >= 0))).toEqual(new Set([0]));
    expect(connected(9, b.fixed, 0)).toBe(true);
  });
});

describe('generating around fixed regions', () => {
  it('keeps fixed regions exactly as given', () => {
    const b = numberBoard(10, 7)!;
    let p = null;
    for (let seed = 1; !p && seed < 2000; seed++) p = generate({ size: 7, seed, fixed: b.fixed, maxAttempts: 1 });
    expect(p).not.toBeNull();
    b.fixed.forEach((g, i) => {
      if (g >= 0) expect(p!.regions[i]).toBe(g);
    });
  });

  it('rejects malformed fixed maps', () => {
    const fixed = new Array(49).fill(-1);
    fixed[0] = 0;
    fixed[48] = 0; // two separate cells
    expect(() => generate({ size: 7, seed: 1, fixed, maxAttempts: 1 })).toThrow(RangeError);
  });

  it('spots layouts that can never hold one star per region', () => {
    const fixed = new Array(49).fill(-1);
    // Two regions confined to the same single column can't both get a star.
    fixed[0] = 0;
    fixed[7] = 1;
    expect(fixedRegionsFeasible(7, fixed)).toBe(false);
    expect(fixedRegionsFeasible(7, numberBoard(10, 7)!.fixed)).toBe(true);
  });
});

describe('story plan', () => {
  const plan = storyPlan();

  it('has 200 levels in chapters of 10', () => {
    expect(plan).toHaveLength(STORY_LEVELS);
    plan.forEach((s, i) => {
      expect(s.level).toBe(i + 1);
      expect(s.chapter).toBe(Math.ceil((i + 1) / LEVELS_PER_CHAPTER));
    });
  });

  it('ends every chapter with a hard milestone', () => {
    for (const s of plan) {
      expect(s.milestone).toBe(s.level % 10 === 0);
      if (s.milestone) expect(s.difficulty).toBe('hard');
    }
  });

  it('keeps hard puzzles to milestones for the first half', () => {
    for (const s of plan.filter((s) => s.level <= 100 && !s.milestone)) expect(s.difficulty).not.toBe('hard');
  });

  it('opens each chapter with an easy breather and starts gently', () => {
    for (const s of plan.filter((s) => s.level % 10 === 1)) expect(s.difficulty).toBe('easy');
    for (const s of plan.slice(0, 5)) {
      expect(s.size).toBe(5);
      expect(s.difficulty).toBe('easy');
    }
  });

  it('grows the board over the story without ever shrinking a chapter', () => {
    let prevMax = 0;
    for (let c = 1; c <= 20; c++) {
      const max = Math.max(...plan.filter((s) => s.chapter === c && !s.milestone).map((s) => s.size));
      expect(max).toBeGreaterThanOrEqual(prevMax);
      prevMax = max;
    }
    expect(plan[0].size).toBe(5);
    expect(plan[STORY_LEVELS - 1].size).toBe(11);
  });

  it('raises the share of medium and hard levels chapter by chapter', () => {
    const tough = (c: number) => plan.filter((s) => s.chapter === c && s.difficulty !== 'easy').length;
    for (let c = 2; c <= 20; c++) expect(tough(c)).toBeGreaterThanOrEqual(tough(c - 1));
  });
});
