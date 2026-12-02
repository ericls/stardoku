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
 * Board size for each chapter. The size climbs quickly at first (a new size almost every
 * chapter up to 9×9), then roughly one size every four or five chapters. Some levels in each
 * chapter go a size down for variety, and the first few levels are 5×5 while players learn the rules.
 */
const CHAPTER_SIZE = [6, 7, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11];
/** Levels 1..TUTORIAL_LEVELS are 5×5, whatever the chapter's size. */
const TUTORIAL_LEVELS = 3;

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
        size: clampSize(level <= TUTORIAL_LEVELS ? MIN_SIZE : code.endsWith('-') ? base - 1 : base),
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

/**
 * Nova challenges: optional bonus puzzles offered every NOVA_EVERY story levels. Each is a random
 * puzzle generated on the device and played with a single life, the nova: one wrong star loses it
 * (and the streak), a solve scores like NOVA_VALUE sparks (see scoring.ts). Unplayed offers don't
 * pile up: there's at most one waiting at a time.
 */
export const NOVA_EVERY = 5;

/** How many nova challenges solving levels 1..solved has unlocked (slot k comes with level k × NOVA_EVERY). */
export function novaSlot(solved: number): number {
  return Math.floor(Math.min(solved, STORY_LEVELS) / NOVA_EVERY);
}

/** The nova challenge on offer after solving levels 1..solved, if the player hasn't taken it up yet. */
export function novaOnOffer(solved: number, taken: number): number | null {
  const slot = novaSlot(solved);
  return slot > taken ? slot : null;
}

/** The story level whose solve unlocks the next nova challenge after slot `slot`. */
export function nextNovaLevel(slot: number): number | null {
  const level = (slot + 1) * NOVA_EVERY;
  return level <= STORY_LEVELS ? level : null;
}

/**
 * What nova challenge `slot` is like: the size the story is heading to (the chapter of the level
 * after the one that unlocked it), so it's a preview of what's coming. Medium until the story's
 * halfway point, hard after, matching when hard levels start turning up mid-chapter.
 */
export function novaSpec(slot: number): { size: number; difficulty: Difficulty } {
  const after = Math.min(STORY_LEVELS, Math.max(1, slot) * NOVA_EVERY + 1);
  const chapter = Math.ceil(after / LEVELS_PER_CHAPTER);
  return {
    size: clampSize(CHAPTER_SIZE[chapter - 1]),
    difficulty: after <= STORY_LEVELS / 2 ? 'medium' : 'hard',
  };
}
