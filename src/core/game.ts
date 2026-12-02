import { attackedCells, emptyMarks, isX, Mark, Marks, Puzzle } from './board';

/** Persistent (shared-tail) stack, so pushing a history entry is O(1) and never copies. */
export interface Stack<T> {
  readonly top: T;
  readonly rest: Stack<T> | null;
}

export interface GameState {
  readonly puzzle: Puzzle;
  /** The board as shown: the player's marks with `locked` applied on top. */
  readonly marks: Marks;
  /**
   * Cells fixed for the rest of the round (Mark.Star, Mark.LockedX or Mark.RevealedX; Mark.Empty =
   * not locked). Used in challenges, where stars can't be taken back and refused stars leave a
   * permanent X, and for cells revealed by items (see items.ts).
   * Locks live outside the undo history: undo, redo and clear never touch locked cells, and only
   * a new game (restart) removes them.
   */
  readonly locked: Marks;
  readonly undoStack: Stack<Marks> | null;
  readonly redoStack: Stack<Marks> | null;
}

export interface MoveOptions {
  /** Mark the row, column, region and neighbours of a newly placed star with X. */
  readonly autoX: boolean;
}

/** What a drag does, decided by the first cell touched. */
export type PaintMode = 'paint' | 'erase';

export function newGame(puzzle: Puzzle, marks?: Marks, locked?: Marks): GameState {
  const cells = puzzle.size * puzzle.size;
  const initial = marks && marks.length === cells ? marks : emptyMarks(puzzle.size);
  const locks = locked && locked.length === cells ? locked : emptyMarks(puzzle.size);
  return { puzzle, marks: withLocks(initial, locks), locked: locks, undoStack: null, redoStack: null };
}

export function isLocked(state: GameState, i: number): boolean {
  return state.locked[i] !== Mark.Empty;
}

/**
 * Records `next` as the new board (locked cells always win). With `coalesce`, it replaces the
 * current board without adding an undo step: a whole drag stroke undoes as one move.
 */
function commit(state: GameState, next: Marks, coalesce = false): GameState {
  next = withLocks(next, state.locked);
  if (sameMarks(state.marks, next)) return state;
  return {
    ...state,
    marks: next,
    undoStack: coalesce ? state.undoStack : { top: state.marks, rest: state.undoStack },
    redoStack: null,
  };
}

/**
 * Tap toggles an X: empty → X → empty (an auto-X counts as an X). Tapping a star removes it.
 * A tap never places a star, so clearing an X can't put a star somewhere by accident.
 */
export function tapCell(state: GameState, i: number): GameState {
  if (isLocked(state, i)) return state;
  const m = state.marks[i];
  if (m === Mark.Empty) return commit(state, withMark(state.marks, i, Mark.X));
  if (isX(m)) return commit(state, withMark(state.marks, i, Mark.Empty));
  return commit(state, withoutStar(state.puzzle, state.marks, i));
}

/**
 * Long-press: put a star here, whatever the cell held. This is the only move that places a star
 * (undo/redo aside), so rules that judge star placement (e.g. a penalty for a wrong star) belong
 * at its call site.
 */
export function placeStar(state: GameState, i: number, opts: MoveOptions): GameState {
  if (state.marks[i] === Mark.Star || isLocked(state, i)) return state;
  return commit(state, withStar(state.puzzle, state.marks, i, opts));
}

/**
 * Challenge version of placeStar: the star is locked in for the rest of the round. Its auto-Xs
 * are ordinary marks (they undo as usual); the star itself stays put.
 */
export function placeLockedStar(state: GameState, i: number, opts: MoveOptions): GameState {
  if (isLocked(state, i)) return state;
  const locked = withMark(state.locked, i, Mark.Star);
  return commit({ ...state, locked }, withStar(state.puzzle, state.marks, i, opts));
}

/**
 * Locks an X on a cell for the rest of the round: where a star was refused (LockedX), or where the
 * cross-out item revealed one (RevealedX). A star on the cell is removed, with its auto-Xs. Not an
 * undo step: undo can't take it back.
 */
export function lockX(state: GameState, i: number, mark: typeof Mark.LockedX | typeof Mark.RevealedX = Mark.LockedX): GameState {
  if (isLocked(state, i)) return state;
  const locked = withMark(state.locked, i, mark);
  const marks = state.marks[i] === Mark.Star ? withoutStar(state.puzzle, state.marks, i) : state.marks;
  return { ...state, locked, marks: withLocks(marks, locked) };
}

/**
 * Starting on an X erases; starting anywhere else paints. A drag that starts on a star paints,
 * which suits the common move of dragging out from a star to cross off its row.
 */
export function strokeModeFor(marks: Marks, i: number): PaintMode {
  return isX(marks[i]) ? 'erase' : 'paint';
}

/**
 * Applies a drag stroke to one cell. Stars are never changed. Pass `coalesce` for every cell
 * after the first one that changed, so the stroke is one undo step.
 */
export function paintCell(state: GameState, i: number, mode: PaintMode, coalesce: boolean): GameState {
  if (isLocked(state, i)) return state;
  const m = state.marks[i];
  if (mode === 'paint' && m === Mark.Empty) return commit(state, withMark(state.marks, i, Mark.X), coalesce);
  if (mode === 'erase' && isX(m)) return commit(state, withMark(state.marks, i, Mark.Empty), coalesce);
  return state;
}

/** Removes every mark that isn't locked. */
export function clearBoard(state: GameState): GameState {
  return commit(state, emptyMarks(state.puzzle.size));
}

export function canUndo(state: GameState): boolean {
  return state.undoStack !== null;
}

export function canRedo(state: GameState): boolean {
  return state.redoStack !== null;
}

export function undo(state: GameState): GameState {
  if (!state.undoStack) return state;
  return {
    ...state,
    marks: withLocks(state.undoStack.top, state.locked),
    undoStack: state.undoStack.rest,
    redoStack: { top: state.marks, rest: state.redoStack },
  };
}

export function redo(state: GameState): GameState {
  if (!state.redoStack) return state;
  return {
    ...state,
    marks: withLocks(state.redoStack.top, state.locked),
    redoStack: state.redoStack.rest,
    undoStack: { top: state.marks, rest: state.undoStack },
  };
}

/** `marks` with every locked cell forced to its locked mark. */
function withLocks(marks: Marks, locked: Marks): Marks {
  if (!locked.some((m) => m !== Mark.Empty)) return marks;
  let next: Mark[] | null = null;
  locked.forEach((m, i) => {
    if (m !== Mark.Empty && marks[i] !== m) {
      next ??= marks.slice();
      next[i] = m;
    }
  });
  return next ?? marks;
}

function withMark(marks: Marks, i: number, m: Mark): Marks {
  const next = marks.slice();
  next[i] = m;
  return next;
}

function withStar(puzzle: Puzzle, marks: Marks, i: number, opts: MoveOptions): Marks {
  const next = marks.slice();
  next[i] = Mark.Star;
  if (opts.autoX) {
    for (const j of attackedCells(puzzle, i)) if (next[j] === Mark.Empty) next[j] = Mark.AutoX;
  }
  return next;
}

/** Removes a star and any auto-Xs that no remaining star still accounts for. */
function withoutStar(puzzle: Puzzle, marks: Marks, i: number): Marks {
  const next = marks.slice();
  next[i] = Mark.Empty;
  if (!next.includes(Mark.AutoX)) return next;
  const stillCovered = new Set<number>();
  next.forEach((m, q) => {
    if (m === Mark.Star) for (const j of attackedCells(puzzle, q)) stillCovered.add(j);
  });
  next.forEach((m, j) => {
    if (m === Mark.AutoX && !stillCovered.has(j)) next[j] = Mark.Empty;
  });
  return next;
}

function sameMarks(a: Marks, b: Marks): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
