/**
 * Story-mode scoring. The current (frontier) level is played with sparks: a wrong star costs one,
 * and losing them all loses the level (it can be retried at once). Solving earns
 * sparks left × the streak multiplier, which then grows by one per solve up to MAX_MULTIPLIER;
 * a loss resets it to 1. Replays of solved levels and practice mode don't score.
 *
 * A nova challenge (see storyPlan.ts) is played with one life, the nova, which counts as
 * NOVA_VALUE sparks when the puzzle is solved: one wrong star loses it, and the streak with it.
 */
export const SPARKS_PER_LEVEL = 3;
export const MAX_MULTIPLIER = 5;
export const NOVA_VALUE = 5;

export interface StoryScore {
  /** Points earned so far. */
  total: number;
  /** Applied to the next solve: 1..MAX_MULTIPLIER. */
  multiplier: number;
  /** Levels solved in a row without losing one. */
  streak: number;
  bestStreak: number;
}

export const INITIAL_STORY_SCORE: StoryScore = { total: 0, multiplier: 1, streak: 0, bestStreak: 0 };

/** What a solve earned, for showing the player. */
export interface SolveBonus {
  sparks: number;
  multiplier: number;
  earned: number;
  total: number;
  nextMultiplier: number;
  /** Earned with a nova: `sparks` is the nova's worth. */
  nova?: boolean;
}

export function sparksLeft(wrongStars: number, sparks = SPARKS_PER_LEVEL): number {
  return Math.max(0, sparks - wrongStars);
}

/** Scores a solve: `sparks` left × multiplier, or with `nova`, a nova's worth × multiplier. */
export function scoreSolve(score: StoryScore, sparks: number, nova = false): { score: StoryScore; bonus: SolveBonus } {
  const worth = nova ? NOVA_VALUE : Math.max(0, sparks);
  const earned = worth * score.multiplier;
  const streak = score.streak + 1;
  const next: StoryScore = {
    total: score.total + earned,
    multiplier: Math.min(MAX_MULTIPLIER, score.multiplier + 1),
    streak,
    bestStreak: Math.max(score.bestStreak, streak),
  };
  return {
    score: next,
    bonus: {
      sparks: worth,
      multiplier: score.multiplier,
      earned,
      total: next.total,
      nextMultiplier: next.multiplier,
      ...(nova ? { nova } : {}),
    },
  };
}

export function scoreLoss(score: StoryScore): StoryScore {
  return { ...score, multiplier: 1, streak: 0 };
}

/** Reads a saved score, tolerating missing or malformed fields. */
export function parseStoryScore(value: unknown): StoryScore {
  const v = (value ?? {}) as Partial<Record<keyof StoryScore, unknown>>;
  const n = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.floor(x))) : min;
  return {
    total: n(v.total, 0),
    multiplier: n(v.multiplier, 1, MAX_MULTIPLIER),
    streak: n(v.streak, 0),
    bestStreak: n(v.bestStreak, 0),
  };
}
