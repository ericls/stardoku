import { Difficulty } from './difficulty';
import { MAX_SIZE, MIN_SIZE } from './generator';

export const STORY_LEVELS = 200;
export const LEVELS_PER_CHAPTER = 10;
export const STORY_CHAPTERS = STORY_LEVELS / LEVELS_PER_CHAPTER;

/** What one story level should be like; scripts/build-story.ts turns each spec into a puzzle. */
export interface StoryLevelSpec {
  level: number;
  chapter: number;
  /** Board size (milestones may end up one size larger if their number doesn't fit). */
  size: number;
  difficulty: Difficulty;
  /**
   * 0..1: how much thinking to aim for among puzzles of this size and difficulty, from the
   * gentlest (0) to the toughest (1). Rises through each chapter, dips at its start.
   */
  effort: number;
  /** The last level of each chapter: the hardest of the chapter, and its regions spell the level number. */
  milestone: boolean;
}

/**
 * Board size for each chapter. Small boards while players learn the rules, then roughly one
 * size every two or three chapters. Some levels in each chapter go a size down for variety.
 */
const CHAPTER_SIZE = [5, 6, 6, 7, 7, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 11];

/**
 * Levels 1–9 of a chapter: E/M/H = easy/medium/hard, "-" = one size smaller. Each chapter opens
 * with a smaller, easy breather. Early on, hard puzzles only appear at the milestone (level 10);
 * from chapter 11 there's one mid-chapter hard level, and from chapter 16 two.
 */
const PATTERNS: { fromChapter: number; levels: string[] }[] = [
  { fromChapter: 1, levels: ['E-', 'E', 'E', 'E-', 'E', 'M', 'E', 'E-', 'M'] },
  { fromChapter: 3, levels: ['E-', 'E', 'M', 'E-', 'M', 'E', 'M', 'E-', 'M'] },
  { fromChapter: 6, levels: ['E-', 'M', 'E', 'M-', 'M', 'E', 'M', 'M-', 'M'] },
  { fromChapter: 11, levels: ['E-', 'M', 'M', 'E-', 'M', 'H', 'E', 'M-', 'M'] },
  { fromChapter: 16, levels: ['E-', 'M', 'H', 'E-', 'M', 'M', 'H-', 'E', 'M'] },
];

const LETTER: Record<string, Difficulty> = { E: 'easy', M: 'medium', H: 'hard' };

export function storyPlan(): StoryLevelSpec[] {
  const specs: StoryLevelSpec[] = [];
  for (let chapter = 1; chapter <= STORY_CHAPTERS; chapter++) {
    const base = CHAPTER_SIZE[chapter - 1];
    const pattern = [...PATTERNS].reverse().find((p) => chapter >= p.fromChapter)!.levels;
    for (let pos = 1; pos <= LEVELS_PER_CHAPTER; pos++) {
      const level = (chapter - 1) * LEVELS_PER_CHAPTER + pos;
      if (pos === LEVELS_PER_CHAPTER) {
        // Milestone: needs room for its number (at least 7×7), and is the chapter's peak.
        specs.push({
          level,
          chapter,
          size: clampSize(Math.max(base, 7)),
          difficulty: 'hard',
          effort: 1,
          milestone: true,
        });
        continue;
      }
      const code = pattern[pos - 1];
      specs.push({
        level,
        chapter,
        size: clampSize(code.endsWith('-') ? base - 1 : base),
        difficulty: LETTER[code[0]],
        // Gentle at the chapter's start, building towards the milestone.
        effort: level <= 3 ? 0 : pos === 1 ? 0.05 : 0.15 + (0.7 * (pos - 2)) / 7,
        milestone: false,
      });
    }
  }
  return specs;
}

function clampSize(size: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));
}
