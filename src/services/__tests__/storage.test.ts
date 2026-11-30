import { loadProgress, nextLevel, practiceTrack, recordSolve } from '../storage';

describe('nextLevel', () => {
  it('returns the first unsolved level of a track', () => {
    const t = practiceTrack('easy', 8);
    expect(nextLevel({}, t)).toBe(1);
    expect(nextLevel({ [t]: { 1: 1000, 2: 2000 } }, t)).toBe(3);
    expect(nextLevel({ [t]: { 1: 1000, 3: 2000 } }, t)).toBe(2);
    expect(nextLevel({ [practiceTrack('hard', 8)]: { 1: 1000 } }, t)).toBe(1);
  });
});

describe('recordSolve', () => {
  it('keeps the best time per track and level, separately per difficulty', async () => {
    await recordSolve(practiceTrack('easy', 6), 1, 5000);
    await recordSolve(practiceTrack('easy', 6), 1, 7000);
    await recordSolve(practiceTrack('hard', 6), 1, 9000);
    const p = await loadProgress();
    expect(p[practiceTrack('easy', 6)][1]).toBe(5000);
    expect(p[practiceTrack('hard', 6)][1]).toBe(9000);
  });
});
