import { EMPTY_STATS, withResult } from '@/core/stats';
import {
  applyStoryLoss,
  applyStorySolve,
  clearPracticeGame,
  loadGame,
  loadPracticeGame,
  loadPracticeStats,
  loadProgress,
  loadSettings,
  loadStoryScore,
  nextLevel,
  practiceKey,
  practiceStorage,
  recordPracticeWin,
  recordSolve,
  saveGame,
  savePracticeGame,
  saveSettings,
  STORY_TRACK,
  storyStorage,
} from '../storage';

const result = (timeMs: number, wrongStars = 0, completedAt = 1) => ({
  timeMs,
  stats: { ...EMPTY_STATS, wrongStars },
  completedAt,
});

describe('nextLevel', () => {
  it('returns the first unsolved level of a track', () => {
    const solved = withResult(undefined, result(1000));
    expect(nextLevel({}, STORY_TRACK)).toBe(1);
    expect(nextLevel({ [STORY_TRACK]: { 1: solved, 2: solved } }, STORY_TRACK)).toBe(3);
    expect(nextLevel({ [STORY_TRACK]: { 1: solved, 3: solved } }, STORY_TRACK)).toBe(2);
    expect(nextLevel({ other: { 1: solved } }, STORY_TRACK)).toBe(1);
  });
});

describe('story progress', () => {
  it('keeps the first and the fastest result per level', async () => {
    await recordSolve(STORY_TRACK, 1, result(7000, 2));
    await recordSolve(STORY_TRACK, 1, result(5000));
    await recordSolve(STORY_TRACK, 2, result(9000));
    const p = await loadProgress();
    const one = p[STORY_TRACK][1];
    expect(one.first.timeMs).toBe(7000);
    expect(one.first.stats.wrongStars).toBe(2);
    expect(one.best.timeMs).toBe(5000);
    expect(one.solves).toBe(2);
    expect(p[STORY_TRACK][2].best.timeMs).toBe(9000);
  });

  it('round-trips saved games with their stats', async () => {
    await saveGame(STORY_TRACK, 3, { regions: [0], marks: [3], elapsedMs: 1200, stats: { ...EMPTY_STATS, wrongStars: 1 } });
    const g = await loadGame(STORY_TRACK, 3);
    expect(g?.stats.wrongStars).toBe(1);
    expect(g?.elapsedMs).toBe(1200);
  });

  it('reports best times through storyStorage', async () => {
    const storage = storyStorage(7);
    expect(await storage.recordSolve(result(8000, 0, 10))).toEqual({ bestMs: 8000, newBest: true });
    expect(await storage.recordSolve(result(9000, 0, 11))).toEqual({ bestMs: 8000, newBest: false });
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

describe('practice', () => {
  const game = {
    difficulty: 'medium' as const,
    size: 5,
    seed: 42,
    solution: [0, 2, 4, 1, 3],
    regions: new Array(25).fill(0),
    marks: new Array(25).fill(0),
    elapsedMs: 3000,
    stats: EMPTY_STATS,
  };

  it('keeps one game in progress, with its puzzle', async () => {
    await savePracticeGame(game);
    expect(await loadPracticeGame()).toEqual(game);
    await clearPracticeGame();
    expect(await loadPracticeGame()).toBeNull();
  });

  it('ignores a malformed saved game', async () => {
    await savePracticeGame({ ...game, size: 99 });
    expect(await loadPracticeGame()).toBeNull();
    await savePracticeGame({ ...game, marks: [0] });
    expect(await loadPracticeGame()).toBeNull();
  });

  it('counts wins and keeps the best time per difficulty and size', async () => {
    expect(await recordPracticeWin('hard', 8, 90000)).toMatchObject({ wins: 1, bestMs: 90000, newBest: true });
    expect(await recordPracticeWin('hard', 8, 120000)).toMatchObject({ wins: 2, bestMs: 90000, newBest: false });
    await recordPracticeWin('easy', 8, 30000);
    const stats = await loadPracticeStats();
    expect(stats[practiceKey('hard', 8)]).toEqual({ wins: 2, bestMs: 90000 });
    expect(stats[practiceKey('easy', 8)]).toEqual({ wins: 1, bestMs: 30000 });
  });

  it('saves through practiceStorage with the puzzle attached, and clears on a win', async () => {
    // Built from a whole saved game, as the practice screen does: its stale marks must not win.
    const storage = practiceStorage(game);
    const marks = game.marks.map((_, i) => (i === 3 ? 1 : 0));
    storage.save({ regions: game.regions, marks, elapsedMs: 500, stats: EMPTY_STATS });
    await new Promise((r) => setTimeout(r, 0));
    const saved = await loadPracticeGame();
    expect(saved?.seed).toBe(42);
    expect(saved?.marks).toEqual(marks);
    expect(saved?.elapsedMs).toBe(500);
    storage.clear();
    await new Promise((r) => setTimeout(r, 0));
    expect(await loadPracticeGame()).toBeNull();
  });

  it('remembers the last practice choice and rejects bad sizes', async () => {
    const settings = await loadSettings();
    await saveSettings({ ...settings, practiceDifficulty: 'hard', practiceSize: 9 });
    expect(await loadSettings()).toMatchObject({ practiceDifficulty: 'hard', practiceSize: 9 });
    await saveSettings({ ...settings, practiceSize: 3 });
    expect((await loadSettings()).practiceSize).toBe(6);
  });

  it('keeps board style choices and rejects unknown ones', async () => {
    const settings = await loadSettings();
    expect(settings).toMatchObject({ appearance: 'system', regionBorders: 'bold', cellGap: 'none' });
    await saveSettings({ ...settings, appearance: 'dark', regionBorders: 'light', cellGap: 'small' });
    expect(await loadSettings()).toMatchObject({ appearance: 'dark', regionBorders: 'light', cellGap: 'small' });
    await saveSettings({
      ...settings,
      appearance: 'sepia' as never,
      regionBorders: 'thick' as never,
      cellGap: 'huge' as never,
    });
    expect(await loadSettings()).toMatchObject({ appearance: 'system', regionBorders: 'bold', cellGap: 'none' });
  });
});
