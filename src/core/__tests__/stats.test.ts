import { EMPTY_STATS, parseStats, withResult, withStarPlaced, withUndo } from '../stats';

describe('play stats', () => {
  it('counts stars placed, wrong stars and undos', () => {
    let s = withStarPlaced(EMPTY_STATS, true);
    s = withStarPlaced(s, false);
    s = withUndo(s);
    expect(s).toEqual({ starsPlaced: 2, wrongStars: 1, undos: 1 });
  });

  it('reads saved stats defensively', () => {
    expect(parseStats(undefined)).toEqual(EMPTY_STATS);
    expect(parseStats({ starsPlaced: 3, wrongStars: -1, undos: 'x' })).toEqual({ starsPlaced: 3, wrongStars: 0, undos: 0 });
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
