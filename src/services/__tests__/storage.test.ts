import { EMPTY_STATS, withResult } from '@/core/stats';
import {
  applyStoryLoss,
  applyStorySolve,
  loadGame,
  loadProgress,
  loadStoryScore,
  nextLevel,
  practiceTrack,
  recordSolve,
  saveGame,
  STORY_TRACK,
} from '../storage';

describe('nextLevel', () => {
  it('returns the first unsolved level of a track', () => {
    const t = practiceTrack('easy', 8);
    const solved = withResult(undefined, { timeMs: 1000, stats: EMPTY_STATS, completedAt: 1 });
    expect(nextLevel({}, t)).toBe(1);
    expect(nextLevel({ [t]: { 1: solved, 2: solved } }, t)).toBe(3);
    expect(nextLevel({ [t]: { 1: solved, 3: solved } }, t)).toBe(2);
    expect(nextLevel({ [practiceTrack('hard', 8)]: { 1: solved } }, t)).toBe(1);
  });
});

describe('recordSolve', () => {
  const result = (timeMs: number, wrongStars = 0) => ({
    timeMs,
    stats: { ...EMPTY_STATS, wrongStars },
    completedAt: 1,
  });

  it('keeps the first and the fastest result per track and level', async () => {
    await recordSolve(practiceTrack('easy', 6), 1, result(7000, 2));
    await recordSolve(practiceTrack('easy', 6), 1, result(5000));
    await recordSolve(practiceTrack('hard', 6), 1, result(9000));
    const p = await loadProgress();
    const easy = p[practiceTrack('easy', 6)][1];
    expect(easy.first.timeMs).toBe(7000);
    expect(easy.first.stats.wrongStars).toBe(2);
    expect(easy.best.timeMs).toBe(5000);
    expect(easy.solves).toBe(2);
    expect(p[practiceTrack('hard', 6)][1].best.timeMs).toBe(9000);
  });

  it('round-trips saved games with their stats', async () => {
    await saveGame(STORY_TRACK, 3, { regions: [0], marks: [3], elapsedMs: 1200, stats: { ...EMPTY_STATS, wrongStars: 1 } });
    const g = await loadGame(STORY_TRACK, 3);
    expect(g?.stats.wrongStars).toBe(1);
    expect(g?.elapsedMs).toBe(1200);
  });
});

describe('story score', () => {
  it('accumulates solves with a growing multiplier and resets it on a loss', async () => {
    expect((await loadStoryScore()).multiplier).toBe(1);
    expect((await applyStorySolve(3)).earned).toBe(3);
    expect((await applyStorySolve(2)).earned).toBe(4);
    const lost = await applyStoryLoss();
    expect(lost).toMatchObject({ total: 7, multiplier: 1, streak: 0, bestStreak: 2 });
    expect(await loadStoryScore()).toEqual(lost);
  });
});
