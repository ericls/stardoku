import { attackedCells, emptyMarks, isX, Mark, Marks, Puzzle } from './board';

/** Persistent (shared-tail) stack, so pushing a history entry is O(1) and never copies. */
export interface Stack<T> {
  readonly top: T;
  readonly rest: Stack<T> | null;
}

export interface GameState {
  readonly puzzle: Puzzle;
  readonly marks: Marks;
  readonly undoStack: Stack<Marks> | null;
  readonly redoStack: Stack<Marks> | null;
}

export interface MoveOptions {
  /** Mark the row, column, region and neighbours of a newly placed star with X. */
  readonly autoX: boolean;
}

/** What a drag does, decided by the first cell touched. */
export type PaintMode = 'paint' | 'erase';

export function newGame(puzzle: Puzzle, marks?: Marks): GameState {
  const initial = marks && marks.length === puzzle.size * puzzle.size ? marks : emptyMarks(puzzle.size);
  return { puzzle, marks: initial, undoStack: null, redoStack: null };
}

/**
 * Records `next` as the new board. With `coalesce`, it replaces the current board without adding
 * an undo step: a whole drag stroke undoes as one move.
 */
function commit(state: GameState, next: Marks, coalesce = false): GameState {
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
  if (state.marks[i] === Mark.Star) return state;
  return commit(state, withStar(state.puzzle, state.marks, i, opts));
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
  const m = state.marks[i];
  if (mode === 'paint' && m === Mark.Empty) return commit(state, withMark(state.marks, i, Mark.X), coalesce);
  if (mode === 'erase' && isX(m)) return commit(state, withMark(state.marks, i, Mark.Empty), coalesce);
  return state;
}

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
    marks: state.undoStack.top,
    undoStack: state.undoStack.rest,
    redoStack: { top: state.marks, rest: state.redoStack },
  };
}

export function redo(state: GameState): GameState {
  if (!state.redoStack) return state;
  return {
    ...state,
    marks: state.redoStack.top,
    redoStack: state.redoStack.rest,
    undoStack: { top: state.marks, rest: state.undoStack },
  };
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
