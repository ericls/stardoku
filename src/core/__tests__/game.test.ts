import { Mark } from '../board';
import {
  canRedo,
  canUndo,
  clearBoard,
  lockX,
  placeLockedStar,
  GameState,
  newGame,
  paintCell,
  placeStar,
  redo,
  strokeModeFor,
  tapCell,
  undo,
} from '../game';
import { FIVE } from '../__fixtures__/puzzles';

const off = { autoX: false };
const on = { autoX: true };

describe('tap', () => {
  it('toggles an X: empty → X → empty', () => {
    let g = newGame(FIVE);
    g = tapCell(g, 12);
    expect(g.marks[12]).toBe(Mark.X);
    g = tapCell(g, 12);
    expect(g.marks[12]).toBe(Mark.Empty);
  });

  it('never places a star, however many times a cell is tapped', () => {
    let g = newGame(FIVE);
    for (let k = 0; k < 10; k++) {
      g = tapCell(g, 7);
      expect(g.marks[7]).not.toBe(Mark.Star);
    }
  });

  it('removes a star with one tap', () => {
    let g = placeStar(newGame(FIVE), 12, off);
    g = tapCell(g, 12);
    expect(g.marks[12]).toBe(Mark.Empty);
  });

  it('never mutates the previous state', () => {
    const g0 = newGame(FIVE);
    const before = g0.marks.slice();
    tapCell(g0, 3);
    expect(g0.marks).toEqual(before);
  });

  it('clears an auto-X like any other X', () => {
    let g = placeStar(newGame(FIVE), 0, on);
    expect(g.marks[1]).toBe(Mark.AutoX);
    g = tapCell(g, 1);
    expect(g.marks[1]).toBe(Mark.Empty);
  });
});

describe('long press', () => {
  it('places a star on empty and X cells', () => {
    let g = placeStar(newGame(FIVE), 12, off);
    expect(g.marks[12]).toBe(Mark.Star);
    g = tapCell(g, 0);
    g = placeStar(g, 0, off);
    expect(g.marks[0]).toBe(Mark.Star);
  });

  it('is a no-op on a star and adds no undo step', () => {
    const g = placeStar(newGame(FIVE), 12, off);
    expect(placeStar(g, 12, off)).toBe(g);
  });
});

describe('drag to paint', () => {
  it('picks the mode from the first cell', () => {
    let g = newGame(FIVE);
    expect(strokeModeFor(g.marks, 0)).toBe('paint');
    g = tapCell(g, 0);
    expect(strokeModeFor(g.marks, 0)).toBe('erase');
    g = placeStar(g, 0, off);
    expect(strokeModeFor(g.marks, 0)).toBe('paint');
  });

  it('paints Xs, skips stars, and undoes as a single step', () => {
    let g = placeStar(newGame(FIVE), 2, off);
    const beforeStroke = g;
    let changed = false;
    for (const i of [0, 1, 2, 3, 4]) {
      const next = paintCell(g, i, 'paint', changed);
      changed ||= next !== g;
      g = next;
    }
    expect(g.marks.slice(0, 5)).toEqual([Mark.X, Mark.X, Mark.Star, Mark.X, Mark.X]);
    g = undo(g);
    expect(g.marks).toEqual(beforeStroke.marks);
  });

  it('erases Xs (manual and auto) but leaves stars and empty cells', () => {
    let g = placeStar(newGame(FIVE), 0, on); // auto-X across row 0
    g = tapCell(g, 12); // manual X
    for (const i of [0, 1, 2, 12, 13]) g = paintCell(g, i, 'erase', true);
    expect(g.marks[0]).toBe(Mark.Star);
    expect(g.marks[1]).toBe(Mark.Empty);
    expect(g.marks[2]).toBe(Mark.Empty);
    expect(g.marks[12]).toBe(Mark.Empty);
    expect(g.marks[13]).toBe(Mark.Empty);
  });

  it('returns the same state when a cell does not change', () => {
    const g = newGame(FIVE);
    expect(paintCell(g, 0, 'erase', false)).toBe(g);
  });
});

describe('auto-X', () => {
  it('marks the row, column, region and neighbours of a new star, only on empty cells', () => {
    let g = tapCell(newGame(FIVE), 6); // manual X stays manual
    g = placeStar(g, 0, on);
    expect(g.marks[0]).toBe(Mark.Star);
    for (const i of [1, 2, 3, 4, 5, 10, 15, 20]) expect(g.marks[i]).toBe(Mark.AutoX);
    expect(g.marks[6]).toBe(Mark.X);
    expect(g.marks[12]).toBe(Mark.Empty);
  });

  it('is off unless enabled', () => {
    const g = placeStar(newGame(FIVE), 0, off);
    expect(g.marks.filter((m) => m !== Mark.Empty)).toHaveLength(1);
  });

  it('places the star and its Xs as one undo step', () => {
    const g = placeStar(newGame(FIVE), 0, on);
    expect(undo(g).marks.every((m) => m === Mark.Empty)).toBe(true);
  });

  it('removes its Xs with the star, keeping Xs another star still covers', () => {
    let g = placeStar(newGame(FIVE), 0, on); // covers row 0
    g = placeStar(g, 24, on); // covers row 4, col 4, region E
    g = tapCell(g, 0); // remove the first star
    expect(g.marks[0]).toBe(Mark.Empty);
    expect(g.marks[1]).toBe(Mark.Empty);
    expect(g.marks[4]).toBe(Mark.AutoX); // column 4, still covered by the star at 24
    expect(g.marks[20]).toBe(Mark.AutoX); // row 4
  });
});

describe('undo / redo', () => {
  it('walks back and forward through unlimited history', () => {
    let g: GameState = newGame(FIVE);
    const snapshots = [g.marks];
    for (let k = 0; k < 500; k++) {
      g = tapCell(g, k % 25);
      snapshots.push(g.marks);
    }
    for (let k = snapshots.length - 1; k > 0; k--) {
      expect(g.marks).toEqual(snapshots[k]);
      g = undo(g);
    }
    expect(g.marks).toEqual(snapshots[0]);
    expect(canUndo(g)).toBe(false);
    for (let k = 1; k < snapshots.length; k++) {
      g = redo(g);
      expect(g.marks).toEqual(snapshots[k]);
    }
    expect(canRedo(g)).toBe(false);
  });

  it('drops the redo branch after a new move', () => {
    let g = tapCell(newGame(FIVE), 0);
    g = undo(g);
    expect(canRedo(g)).toBe(true);
    g = tapCell(g, 1);
    expect(canRedo(g)).toBe(false);
  });

  it('treats undo/redo with no history as no-ops', () => {
    const g = newGame(FIVE);
    expect(undo(g)).toBe(g);
    expect(redo(g)).toBe(g);
  });

  it('can undo clearing the board', () => {
    let g = placeStar(newGame(FIVE), 0, on);
    const full = g.marks;
    g = clearBoard(g);
    expect(g.marks.every((m) => m === Mark.Empty)).toBe(true);
    expect(undo(g).marks).toEqual(full);
  });
});

describe('newGame', () => {
  it('restores saved marks and ignores marks of the wrong size', () => {
    const saved = newGame(FIVE).marks.map((_, i) => (i === 3 ? Mark.Star : Mark.Empty));
    expect(newGame(FIVE, saved).marks[3]).toBe(Mark.Star);
    expect(newGame(FIVE, [Mark.Star]).marks.every((m) => m === Mark.Empty)).toBe(true);
  });
});

describe('locked cells (challenges)', () => {
  it('keeps a refused star as a locked X that no move, clear or undo can change', () => {
    let g = tapCell(newGame(FIVE), 3); // an ordinary X to undo later
    g = lockX(g, 6);
    expect(g.marks[6]).toBe(Mark.LockedX);
    expect(tapCell(g, 6)).toBe(g);
    expect(paintCell(g, 6, 'erase', false)).toBe(g);
    expect(placeStar(g, 6, off)).toBe(g);
    expect(clearBoard(g).marks[6]).toBe(Mark.LockedX);
    const undone = undo(g);
    expect(undone.marks[3]).toBe(Mark.Empty); // the ordinary X is undone…
    expect(undone.marks[6]).toBe(Mark.LockedX); // …the locked one stays
    expect(redo(undone).marks[6]).toBe(Mark.LockedX);
  });

  it('keeps a locked star through tap, clear and undo, while its auto-Xs undo as usual', () => {
    let g = placeLockedStar(newGame(FIVE), 0, on);
    expect(g.marks[0]).toBe(Mark.Star);
    expect(g.marks[1]).toBe(Mark.AutoX);
    expect(tapCell(g, 0)).toBe(g);
    expect(clearBoard(g).marks[0]).toBe(Mark.Star);
    g = undo(g);
    expect(g.marks[0]).toBe(Mark.Star);
    expect(g.marks[1]).toBe(Mark.Empty);
  });

  it('treats a locked X as an X for the rules and for drags', () => {
    const g = lockX(newGame(FIVE), 6);
    expect(strokeModeFor(g.marks, 6)).toBe('erase');
  });

  it('locks a revealed X, taking any star there off the board with its auto-Xs', () => {
    let g = placeStar(newGame(FIVE), 6, on);
    expect(g.marks[0]).toBe(Mark.AutoX);
    g = lockX(g, 6, Mark.RevealedX);
    expect(g.marks[6]).toBe(Mark.RevealedX);
    expect(g.marks[0]).toBe(Mark.Empty);
    expect(tapCell(g, 6)).toBe(g);
    expect(clearBoard(g).marks[6]).toBe(Mark.RevealedX);
    expect(undo(g).marks[6]).toBe(Mark.RevealedX);
  });

  it('restores locks from a save, and a new game clears them', () => {
    const locked = newGame(FIVE).marks.map((_, i) => (i === 6 ? Mark.LockedX : Mark.Empty));
    const g = newGame(FIVE, undefined, locked);
    expect(g.marks[6]).toBe(Mark.LockedX);
    expect(tapCell(g, 6)).toBe(g);
    expect(newGame(FIVE).marks[6]).toBe(Mark.Empty);
  });
});
