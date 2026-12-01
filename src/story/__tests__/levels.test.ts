import { validateRegions } from '@/core/board';
import { solveLogically } from '@/core/logic';
import { analyze, solutionToMarks } from '@/core/rules';
import { solve } from '@/core/solver';
import { storyPlan } from '@/core/storyPlan';
import { STORY_LEVEL_COUNT, storyLevel } from '../levels';

const RANK = { easy: 0, medium: 1, hard: 2 };

// The shipped story levels (src/story/levels.json, built by `pnpm build:story`).
describe('story levels', () => {
  const plan = storyPlan();

  it('ships every planned level', () => {
    expect(STORY_LEVEL_COUNT).toBe(plan.length);
  });

  it('are valid, have exactly one solution, and need no guessing', () => {
    for (let n = 1; n <= STORY_LEVEL_COUNT; n++) {
      const p = storyLevel(n)!;
      expect(p.level).toBe(n);
      expect(validateRegions(p)).toBe(true);
      expect(solve(p, 2)).toEqual([p.solution]);
      expect(solveLogically(p).solved).toBe(true);
      expect(analyze(p, solutionToMarks(p.size, p.solution)).solved).toBe(true);
    }
  });

  it('follow the plan: regular levels match its difficulty and size, milestones are its peak', () => {
    for (const spec of plan) {
      const p = storyLevel(spec.level)!;
      if (spec.milestone) {
        expect(p.milestone).toBe(true);
        expect(RANK[p.difficulty]).toBeGreaterThanOrEqual(RANK.medium);
        expect(p.size).toBeGreaterThanOrEqual(spec.size);
        expect(p.featured?.length).toBeGreaterThan(0);
      } else {
        expect(p.difficulty).toBe(spec.difficulty);
        expect(p.size).toBe(spec.size);
        expect(p.milestone).toBe(false);
      }
    }
  });

  it('returns null for levels that do not exist', () => {
    expect(storyLevel(0)).toBeNull();
    expect(storyLevel(STORY_LEVEL_COUNT + 1)).toBeNull();
    expect(storyLevel(1.5)).toBeNull();
  });
});
