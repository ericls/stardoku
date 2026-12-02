import { INITIAL_INVENTORY } from '@/core/items';
import { EMPTY_STATS, withResult } from '@/core/stats';
import {
  applyNovaLoss,
  applyStoryLoss,
  applyStorySolve,
  clearPracticeGame,
  eraseProgress,
  loadGame,
  loadInventory,
  loadNovaRecord,
  loadNovaStatus,
  loadPracticeGame,
  loadPracticeStats,
  loadProgress,
  loadSettings,
  loadStoryScore,
  nextLevel,
  NovaGame,
  novaStorage,
  practiceKey,
  practiceStorage,
  recordPracticeWin,
  recordSolve,
  saveGame,
  saveInventory,
  savePracticeGame,
  saveSettings,
  startNovaGame,
  STORY_TRACK,
  storyStorage,
} from '../storage';
import { NOVA_EVERY } from '@/core/storyPlan';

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
    expect(settings).toMatchObject({ appearance: 'system', motion: 'system', regionBorders: 'bold', cellGap: 'none' });
    await saveSettings({ ...settings, appearance: 'dark', motion: 'reduced', regionBorders: 'light', cellGap: 'small' });
    expect(await loadSettings()).toMatchObject({ appearance: 'dark', motion: 'reduced', regionBorders: 'light', cellGap: 'small' });
    await saveSettings({
      ...settings,
      appearance: 'sepia' as never,
      motion: 'wobbly' as never,
      regionBorders: 'thick' as never,
      cellGap: 'huge' as never,
    });
    expect(await loadSettings()).toMatchObject({ appearance: 'system', motion: 'system', regionBorders: 'bold', cellGap: 'none' });
  });
});

describe('eraseProgress', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('erases progress, scores, saves and practice stats, but keeps settings', async () => {
    const settings = { ...(await loadSettings()), haptics: false };
    await saveSettings(settings);
    await recordSolve(STORY_TRACK, 1, result(5000));
    await applyStorySolve(3);
    await saveGame(STORY_TRACK, 2, { regions: [0], marks: [0], elapsedMs: 0, stats: EMPTY_STATS });
    await recordPracticeWin('easy', 5, 1000);
    await saveInventory({ starReveal: 0, crossOut: 1 });
    await eraseProgress();
    expect(await loadInventory()).toEqual(INITIAL_INVENTORY);
    expect(await loadProgress()).toEqual({});
    expect((await loadStoryScore()).total).toBe(0);
    expect(await loadGame(STORY_TRACK, 2)).toBeNull();
    expect(await loadPracticeStats()).toEqual({});
    expect(await loadSettings()).toEqual(settings);
  });

  it('stops games opened before the erase from saving themselves back', async () => {
    const story = storyStorage(4);
    const practice = practiceStorage({ difficulty: 'easy', size: 5, seed: 1, solution: [0, 2, 4, 1, 3] });
    await eraseProgress();
    const saved = { regions: new Array(25).fill(0), marks: new Array(25).fill(0), elapsedMs: 0, stats: EMPTY_STATS };
    story.save(saved);
    practice.save(saved);
    await story.recordSolve(result(1000));
    await practice.recordSolve(result(1000));
    await tick();
    expect(await loadGame(STORY_TRACK, 4)).toBeNull();
    expect(await loadPracticeGame()).toBeNull();
    expect(await loadProgress()).toEqual({});
    expect(await loadPracticeStats()).toEqual({});
    // Games opened after the erase save as usual.
    storyStorage(4).save(saved);
    await tick();
    expect(await loadGame(STORY_TRACK, 4)).not.toBeNull();
  });
});

describe('inventory', () => {
  it('starts with the starting set and keeps what was saved', async () => {
    await eraseProgress();
    expect(await loadInventory()).toEqual(INITIAL_INVENTORY);
    await saveInventory({ starReveal: 2, crossOut: 0 });
    expect(await loadInventory()).toEqual({ starReveal: 2, crossOut: 0 });
  });
});

describe('nova challenges', () => {
  const game: NovaGame = {
    slot: 1,
    difficulty: 'medium',
    size: 5,
    seed: 7,
    solution: [0, 2, 4, 1, 3],
    regions: new Array(25).fill(0),
    marks: new Array(25).fill(0),
    elapsedMs: 0,
    stats: EMPTY_STATS,
  };
  const solveLevels = async (n: number) => {
    for (let level = 1; level <= n; level++) await recordSolve(STORY_TRACK, level, result(1000));
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it(`are offered after every ${NOVA_EVERY}th level and used up once taken`, async () => {
    await eraseProgress();
    await solveLevels(NOVA_EVERY - 1);
    expect(await loadNovaStatus()).toEqual({ game: null, offer: null, nextAt: NOVA_EVERY });
    await recordSolve(STORY_TRACK, NOVA_EVERY, result(1000));
    expect(await loadNovaStatus()).toEqual({ game: null, offer: 1, nextAt: NOVA_EVERY * 2 });
    // A level being solved right now counts before its solve is recorded.
    expect((await loadNovaStatus(NOVA_EVERY * 2)).offer).toBe(2);

    await startNovaGame(game);
    expect(await loadNovaStatus()).toMatchObject({ game: { seed: 7, slot: 1 }, offer: null });
    novaStorage(game).clear();
    await flush();
    expect(await loadNovaStatus()).toMatchObject({ game: null, offer: null });
  });

  it('never resumes a saved attempt that holds a wrong star', async () => {
    await eraseProgress();
    await solveLevels(NOVA_EVERY);
    novaStorage(game).save({ ...game, stats: { ...EMPTY_STATS, wrongStars: 1 } });
    await flush();
    expect((await loadNovaStatus()).game).toBeNull();
  });

  it('record wins with the best time, and losses, which reset the streak', async () => {
    await eraseProgress();
    await applyStorySolve(3);
    await applyStorySolve(3);
    const bonus = await applyStorySolve(1, true);
    expect(bonus).toMatchObject({ nova: true, sparks: 5, multiplier: 3, earned: 15 });
    expect(await novaStorage(game).recordSolve(result(5000))).toEqual({ bestMs: 5000, newBest: true });
    expect(await novaStorage(game).recordSolve(result(8000))).toEqual({ bestMs: 5000, newBest: false });
    await applyNovaLoss();
    expect(await loadNovaRecord()).toEqual({ taken: 0, wins: 2, losses: 1, bestMs: 5000 });
    expect(await loadStoryScore()).toMatchObject({ multiplier: 1, streak: 0 });
  });
});
