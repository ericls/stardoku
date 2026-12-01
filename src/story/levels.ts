import { LEVELS_PER_CHAPTER } from '@/core/storyPlan';
import { decodeStoryLevel, StoryLevelData, StoryPuzzle } from './format';
import data from './levels.json';

/** The story levels shipped with the app, built by `pnpm build:story` (scripts/build-story.ts). */
const LEVELS = (data as { version: number; levels: StoryLevelData[] }).levels;

export const STORY_LEVEL_COUNT = LEVELS.length;

const cache = new Map<number, StoryPuzzle>();

/** Story level `n` (1-based), or null if there's no such level. */
export function storyLevel(n: number): StoryPuzzle | null {
  if (!Number.isInteger(n) || n < 1 || n > LEVELS.length) return null;
  let puzzle = cache.get(n);
  if (!puzzle) {
    puzzle = decodeStoryLevel(LEVELS[n - 1]);
    cache.set(n, puzzle);
  }
  return puzzle;
}

export function isMilestone(level: number): boolean {
  return level % LEVELS_PER_CHAPTER === 0;
}
