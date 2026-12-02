import {
  INITIAL_STORY_SCORE,
  MAX_MULTIPLIER,
  NOVA_VALUE,
  parseStoryScore,
  scoreLoss,
  scoreSolve,
  SPARKS_PER_LEVEL,
  sparksLeft,
} from '../scoring';

describe('story scoring', () => {
  it('counts sparks down with wrong stars, never below zero', () => {
    expect(sparksLeft(0)).toBe(SPARKS_PER_LEVEL);
    expect(sparksLeft(1)).toBe(SPARKS_PER_LEVEL - 1);
    expect(sparksLeft(SPARKS_PER_LEVEL + 2)).toBe(0);
  });

  it('scores sparks left × multiplier, then raises the multiplier', () => {
    const { score, bonus } = scoreSolve(INITIAL_STORY_SCORE, 3);
    expect(bonus).toEqual({ sparks: 3, multiplier: 1, earned: 3, total: 3, nextMultiplier: 2 });
    expect(score).toEqual({ total: 3, multiplier: 2, streak: 1, bestStreak: 1 });
    const second = scoreSolve(score, 2);
    expect(second.bonus.earned).toBe(4); // 2 sparks × 2
    expect(second.score.total).toBe(7);
  });

  it(`caps the multiplier at ×${MAX_MULTIPLIER}`, () => {
    let s = INITIAL_STORY_SCORE;
    for (let i = 0; i < 10; i++) s = scoreSolve(s, 3).score;
    expect(s.multiplier).toBe(MAX_MULTIPLIER);
    expect(scoreSolve(s, 3).bonus.earned).toBe(3 * MAX_MULTIPLIER);
  });

  it('resets the multiplier and streak on a loss, keeping the total and best streak', () => {
    let s = INITIAL_STORY_SCORE;
    for (let i = 0; i < 4; i++) s = scoreSolve(s, 3).score;
    const lost = scoreLoss(s);
    expect(lost.multiplier).toBe(1);
    expect(lost.streak).toBe(0);
    expect(lost.total).toBe(s.total);
    expect(lost.bestStreak).toBe(4);
  });

  it(`scores a nova as ${NOVA_VALUE} sparks, and keeps the streak going`, () => {
    const first = scoreSolve(INITIAL_STORY_SCORE, 3).score;
    const { score, bonus } = scoreSolve(first, 1, true);
    expect(bonus).toEqual({ sparks: NOVA_VALUE, multiplier: 2, earned: NOVA_VALUE * 2, total: 3 + NOVA_VALUE * 2, nextMultiplier: 3, nova: true });
    expect(score.streak).toBe(2);
  });

  it('reads saved scores defensively', () => {
    expect(parseStoryScore(null)).toEqual(INITIAL_STORY_SCORE);
    expect(parseStoryScore({ total: 12.7, multiplier: 99, streak: -3 })).toEqual({
      total: 12,
      multiplier: MAX_MULTIPLIER,
      streak: 0,
      bestStreak: 0,
    });
  });
});
