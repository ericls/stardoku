import { Technique } from './logic';

/**
 * Player-facing difficulty, from the hardest deduction a puzzle needs:
 * - easy: singles and simple confinement (a region stuck in one line, or a line in one region);
 * - medium: also "a star here would empty a row/column/region";
 * - hard: also confinement across several groups at once.
 */
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export function difficultyOf(technique: Technique): Difficulty {
  if (technique <= Technique.Confinement) return 'easy';
  if (technique === Technique.WouldEmptyGroup) return 'medium';
  return 'hard';
}

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value);
}
