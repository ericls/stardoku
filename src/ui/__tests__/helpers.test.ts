import { formatTime } from '../format';
import { cellAt, cellsBetween } from '../gesture';
import { boardLayout } from '../layout';

describe('cellAt', () => {
  it('maps points to cells and rejects points outside the board', () => {
    expect(cellAt(8, 50, 0, 0)).toBe(0);
    expect(cellAt(8, 50, 399.9, 399.9)).toBe(63);
    expect(cellAt(8, 50, 125, 260)).toBe(5 * 8 + 2);
    expect(cellAt(8, 50, -1, 10)).toBe(-1);
    expect(cellAt(8, 50, 10, 400)).toBe(-1);
  });
});

describe('cellsBetween', () => {
  it('fills the cells a fast drag skipped, excluding the start', () => {
    expect(cellsBetween(8, 0, 4)).toEqual([1, 2, 3, 4]);
    expect(cellsBetween(8, 4, 0)).toEqual([3, 2, 1, 0]);
    expect(cellsBetween(8, 0, 24)).toEqual([8, 16, 24]);
    expect(cellsBetween(8, 0, 27)).toEqual([9, 18, 27]);
  });

  it('produces a connected path for any pair', () => {
    for (let a = 0; a < 36; a++) {
      for (let b = 0; b < 36; b++) {
        const path = cellsBetween(6, a, b);
        if (a === b) {
          expect(path).toEqual([]);
          continue;
        }
        expect(path[path.length - 1]).toBe(b);
        let prev = a;
        for (const c of path) {
          expect(Math.abs(Math.floor(c / 6) - Math.floor(prev / 6))).toBeLessThanOrEqual(1);
          expect(Math.abs((c % 6) - (prev % 6))).toBeLessThanOrEqual(1);
          prev = c;
        }
      }
    }
  });
});

describe('boardLayout', () => {
  it('fits 11×11 on a 402pt-wide phone, shrinking the gutter to make cells bigger', () => {
    const l = boardLayout(11, 402, 520);
    expect(l.gutter).toBe(8);
    expect(l.cell).toBe(35);
    expect(l.board + l.gutter * 2).toBeLessThanOrEqual(402);
  });

  it('keeps a roomy gutter when cells are comfortably large', () => {
    const l = boardLayout(6, 402, 520);
    expect(l.gutter).toBe(20);
    expect(l.cell).toBe(60);
  });

  it('never overflows the available space for any size', () => {
    for (let size = 5; size <= 11; size++) {
      for (const [w, h] of [
        [320, 360],
        [375, 420],
        [402, 520],
        [820, 900],
      ]) {
        const l = boardLayout(size, w, h);
        expect(l.board + l.gutter * 2).toBeLessThanOrEqual(w);
        expect(l.board).toBeLessThanOrEqual(h);
        expect(l.cell).toBeGreaterThan(0);
      }
    }
  });

  it('is limited by height as well as width', () => {
    expect(boardLayout(6, 1000, 300).board).toBeLessThanOrEqual(300);
  });

  it('caps cells on big screens', () => {
    expect(boardLayout(5, 1200, 1200).cell).toBeLessThanOrEqual(72);
  });
});

describe('formatTime', () => {
  it('formats minutes and hours', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(83_400)).toBe('1:23');
    expect(formatTime(3_723_000)).toBe('1:02:03');
    expect(formatTime(-5)).toBe('0:00');
  });
});
