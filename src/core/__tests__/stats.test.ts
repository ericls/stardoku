import { EMPTY_STATS, parseStats, withItemUsed, withResult, withStarPlaced, withUndo } from '../stats';

describe('play stats', () => {
  it('counts stars placed, wrong stars, undos and items used', () => {
    let s = withStarPlaced(EMPTY_STATS, true);
    s = withStarPlaced(s, false);
    s = withUndo(s);
    s = withItemUsed(s, 'crossOut');
    s = withItemUsed(s, 'crossOut');
    s = withItemUsed(s, 'starReveal');
    expect(s).toEqual({ starsPlaced: 2, wrongStars: 1, undos: 1, starReveals: 1, crossOuts: 2 });
  });

  it('reads saved stats defensively', () => {
    expect(parseStats(undefined)).toEqual(EMPTY_STATS);
    expect(parseStats({ starsPlaced: 3, wrongStars: -1, undos: 'x' })).toEqual({ ...EMPTY_STATS, starsPlaced: 3 });
  });

  it('keeps the first and fastest result and counts solves', () => {
    const r = (timeMs: number, completedAt: number) => ({ timeMs, stats: EMPTY_STATS, completedAt });
    let rec = withResult(undefined, r(5000, 1));
    rec = withResult(rec, r(3000, 2));
    rec = withResult(rec, r(4000, 3));
    expect(rec.first.completedAt).toBe(1);
    expect(rec.best.timeMs).toBe(3000);
    expect(rec.solves).toBe(3);
  });
});
