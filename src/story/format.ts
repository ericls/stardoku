import { SolvedPuzzle } from '@/core/board';
import { Difficulty, isDifficulty } from '@/core/difficulty';
import { GeneratedPuzzle } from '@/core/generator';
import { LEVELS_PER_CHAPTER } from '@/core/storyPlan';

/** One story level as stored in levels.json. Regions are one base-36 character per cell. */
export interface StoryLevelData {
  level: number;
  size: number;
  difficulty: Difficulty;
  /** Hardest technique needed (see Technique). */
  technique: number;
  effort: number;
  regions: string;
  solution: number[];
  /** Milestones: regions that draw the level number. */
  featured?: number[];
}

export interface StoryPuzzle extends SolvedPuzzle {
  readonly level: number;
  readonly difficulty: Difficulty;
  /** Last level of a chapter (its peak); `featured` is set when its regions spell the number. */
  readonly milestone: boolean;
}

export function encodeStoryLevel(level: number, p: GeneratedPuzzle, featured?: number[]): StoryLevelData {
  return {
    level,
    size: p.size,
    difficulty: p.difficulty,
    technique: p.technique,
    effort: p.effort,
    regions: p.regions.map((g) => g.toString(36)).join(''),
    solution: [...p.solution],
    ...(featured ? { featured } : {}),
  };
}

export function decodeStoryLevel(d: StoryLevelData): StoryPuzzle {
  if (d.regions.length !== d.size * d.size || d.solution.length !== d.size || !isDifficulty(d.difficulty)) {
    throw new Error(`malformed story level ${d.level}`);
  }
  return {
    level: d.level,
    size: d.size,
    regions: [...d.regions].map((ch) => parseInt(ch, 36)),
    solution: d.solution,
    difficulty: d.difficulty,
    featured: d.featured,
    milestone: d.level % LEVELS_PER_CHAPTER === 0,
  };
}
