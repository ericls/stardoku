import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Mark, SolvedPuzzle } from '@/core/board';
import {
  canRedo,
  canUndo,
  clearBoard,
  GameState,
  isLocked,
  lockX,
  newGame,
  PaintMode,
  paintCell,
  placeLockedStar,
  placeStar,
  redo,
  strokeModeFor,
  tapCell,
  undo,
} from '@/core/game';
import { Item, pickReveal } from '@/core/items';
import { analyze, Analysis } from '@/core/rules';
import { SolveBonus, sparksLeft } from '@/core/scoring';
import { EMPTY_STATS, LevelResult, PlayStats, withItemUsed, withStarPlaced, withUndo } from '@/core/stats';
import { haptics } from '@/services/haptics';
import { GameStorage, SavedGame } from '@/services/storage';
import { BoardHandlers } from './gesture';

interface Snapshot {
  game: GameState;
  analysis: Analysis;
  stats: PlayStats;
}

export interface SolveResult {
  timeMs: number;
  bestMs: number;
  newBest: boolean;
  /** Points earned, when the level was played as a challenge. */
  bonus?: SolveBonus;
}

/**
 * Checked play with lives, for story mode's current level. Stars are locked in once placed (they
 * can't be removed); a wrong star is refused, costs a spark, and leaves a locked X. Running out
 * of sparks loses the level. Only restarting clears the locks, and that costs the streak.
 */
export interface Challenge {
  sparks: number;
  /**
   * A nova challenge: one life, the nova (`sparks` is 1), and one attempt. Giving up loses it
   * (`forfeit`) instead of starting over, and a loss can't be retried.
   */
  nova?: boolean;
  /** Scores the solve; called once, before the solve is recorded. */
  onSolve(sparksLeft: number): Promise<SolveBonus>;
  onLose(): void;
  /** The player restarted mid-round, giving up the attempt (same penalty as a loss). */
  onRestart(): void;
}

const SAVE_DELAY_MS = 400;

export interface GameOptions {
  puzzle: SolvedPuzzle;
  /** Where progress is saved and the solve recorded (story level or practice game). */
  storage: GameStorage;
  saved: SavedGame | null;
  autoX: boolean;
  challenge?: Challenge;
}

function isSolutionCell(puzzle: SolvedPuzzle, cell: number): boolean {
  return puzzle.solution[Math.floor(cell / puzzle.size)] === cell % puzzle.size;
}

/**
 * Whether a save can be resumed. In a challenge, a save from before challenges existed may hold
 * wrong stars or have no sparks left; that attempt starts over instead.
 */
function canRestore(puzzle: SolvedPuzzle, saved: SavedGame | null, challenge?: Challenge): saved is SavedGame {
  if (!saved || saved.regions.join() !== puzzle.regions.join()) return false;
  if (!challenge) return true;
  const wrongStarOnBoard = saved.marks.some((m, i) => m === Mark.Star && !isSolutionCell(puzzle, i));
  return !wrongStarOnBoard && sparksLeft(saved.stats.wrongStars, challenge.sparks) > 0;
}

export function useGame({ puzzle, storage, saved, autoX, challenge }: GameOptions) {
  const restorable = canRestore(puzzle, saved, challenge);
  const [snap, setSnap] = useState<Snapshot>(() => {
    const game = newGame(
      puzzle,
      restorable ? (saved.marks as Mark[]) : undefined,
      restorable && saved.locked ? (saved.locked as Mark[]) : undefined,
    );
    return { game, analysis: analyze(puzzle, game.marks), stats: restorable ? saved.stats : EMPTY_STATS };
  });
  const snapRef = useRef(snap);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [lost, setLost] = useState(false);
  const lostRef = useRef(false);
  /** A rejected star to flash on the board; `key` restarts the animation for repeat mistakes. */
  const [flash, setFlash] = useState<{ cell: number; key: number } | null>(null);
  const opts = useMemo(() => ({ autoX }), [autoX]);
  const challengeRef = useRef(challenge);
  useEffect(() => {
    challengeRef.current = challenge;
  });

  // --- Timer: runs while the screen is focused, the app is in the foreground, and in play. ---
  const timer = useRef({
    accumulated: restorable ? saved.elapsedMs : 0,
    since: null as number | null,
  });
  const elapsed = useCallback(() => {
    const t = timer.current;
    return t.accumulated + (t.since === null ? 0 : Date.now() - t.since);
  }, []);
  const stopTimer = useCallback(() => {
    const t = timer.current;
    if (t.since !== null) t.accumulated += Date.now() - t.since;
    t.since = null;
    return t.accumulated;
  }, []);
  // What the clock shows; refreshed once a second from the timer above.
  const [elapsedMs, setElapsedMs] = useState(() => (restorable ? saved.elapsedMs : 0));

  // --- Persistence ---
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persist = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (snapRef.current.analysis.solved || lostRef.current) return;
    storage.save({
      regions: [...puzzle.regions],
      marks: [...snapRef.current.game.marks],
      locked: [...snapRef.current.game.locked],
      elapsedMs: elapsed(),
      stats: snapRef.current.stats,
    });
  }, [puzzle, storage, elapsed]);

  const pause = useCallback(() => {
    stopTimer();
    persist();
  }, [stopTimer, persist]);
  const resume = useCallback(() => {
    if (timer.current.since === null && !snapRef.current.analysis.solved && !lostRef.current) {
      timer.current.since = Date.now();
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (AppState.currentState === 'active') resume();
      const sub = AppState.addEventListener('change', (s) => (s === 'active' ? resume() : pause()));
      const tick = setInterval(() => setElapsedMs(elapsed()), 1000);
      return () => {
        sub.remove();
        clearInterval(tick);
        pause();
      };
    }, [pause, resume, elapsed]),
  );

  // --- Moves ---
  const commitSnapshot = useCallback((next: Snapshot) => {
    snapRef.current = next;
    setSnap(next);
  }, []);

  const finishSolved = useCallback(
    async (stats: PlayStats) => {
      haptics.success();
      const timeMs = stopTimer();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      storage.clear();
      const c = challengeRef.current;
      const bonus = c ? await c.onSolve(sparksLeft(stats.wrongStars, c.sparks)) : undefined;
      const solve: LevelResult = { timeMs, stats, completedAt: Date.now(), ...(bonus ? { score: bonus.earned } : {}) };
      const { bestMs, newBest } = await storage.recordSolve(solve);
      setResult({ timeMs, bestMs, newBest, bonus });
    },
    [storage, stopTimer],
  );

  /** Applies a move; `count` updates the play stats, only if the move changed the board. */
  const apply = useCallback(
    (move: (g: GameState) => GameState, count?: (stats: PlayStats) => PlayStats) => {
      const prev = snapRef.current;
      if (prev.analysis.solved || lostRef.current) return;
      const game = move(prev.game);
      if (game === prev.game) return;
      const analysis = analyze(puzzle, game.marks);
      const next = { game, analysis, stats: count ? count(prev.stats) : prev.stats };
      commitSnapshot(next);

      if (analysis.solved) {
        finishSolved(next.stats);
        return;
      }
      if (analysis.violationCount > prev.analysis.violationCount) haptics.conflict();
      else if (analysis.starCount > prev.analysis.starCount) haptics.star();
      else haptics.selection();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(persist, SAVE_DELAY_MS);
    },
    [puzzle, persist, finishSolved, commitSnapshot],
  );

  /** Ends the round as lost: the save goes (a lost attempt can't be resumed) and the challenge is told. */
  const lose = useCallback(
    (c: Challenge) => {
      lostRef.current = true;
      setLost(true);
      stopTimer();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      storage.clear();
      c.onLose();
    },
    [stopTimer, storage],
  );

  /**
   * Challenge only: a star on a wrong cell is refused. The cell gets a locked X, a spark is lost,
   * and the progress is saved at once so quitting can't undo the penalty. No sparks left: lost.
   */
  const rejectStar = useCallback(
    (cell: number, c: Challenge) => {
      const prev = snapRef.current;
      if (prev.analysis.solved || lostRef.current) return;
      const game = lockX(prev.game, cell);
      const stats = withStarPlaced(prev.stats, false);
      commitSnapshot({ game, analysis: game === prev.game ? prev.analysis : analyze(puzzle, game.marks), stats });
      haptics.conflict();
      setFlash({ cell, key: Date.now() });
      if (sparksLeft(stats.wrongStars, c.sparks) > 0) {
        persist();
        return;
      }
      lose(c);
    },
    [puzzle, persist, lose, commitSnapshot],
  );

  /** A cell just revealed by the cross-out item, for the board to highlight; `key` as for `flash`. */
  const [revealed, setRevealed] = useState<{ cell: number; key: number } | null>(null);

  /**
   * Uses an item on this board: reveals a star (placed and locked, auto-Xs included) or a cell to
   * cross out (locked X). Saved at once, like the item it costs. Returns false if there was
   * nothing to reveal or the game is over, so the caller only spends the item on success.
   */
  const reveal = useCallback(
    (item: Item): boolean => {
      const prev = snapRef.current;
      if (prev.analysis.solved || lostRef.current) return false;
      const cell = pickReveal(item, puzzle, prev.game.marks, prev.game.locked);
      if (cell === null) return false;
      const count = (stats: PlayStats) => withItemUsed(stats, item);
      if (item === 'starReveal') {
        apply((g) => placeLockedStar(g, cell, opts), count);
      } else {
        apply((g) => lockX(g, cell, Mark.RevealedX), count);
        setRevealed({ cell, key: Date.now() });
      }
      persist();
      return true;
    },
    [puzzle, apply, opts, persist],
  );

  // Flush a pending save when leaving the screen.
  useEffect(() => () => persist(), [persist]);

  const stroke = useRef<{ mode: PaintMode; changed: boolean }>({ mode: 'paint', changed: false });
  const paint = useCallback(
    (cell: number) => {
      const s = stroke.current;
      apply((g) => {
        const next = paintCell(g, cell, s.mode, s.changed);
        if (next !== g) s.changed = true;
        return next;
      });
    },
    [apply],
  );

  const handlers: BoardHandlers = useMemo(
    () => ({
      onTap: (cell) => apply((g) => tapCell(g, cell)),
      // The only way a star gets placed, so this is where right and wrong stars are counted.
      onLongPress: (cell) => {
        const correct = isSolutionCell(puzzle, cell);
        const c = challengeRef.current;
        if (c) {
          // Locked cells (placed stars, refused spots) are settled: holding them does nothing.
          if (isLocked(snapRef.current.game, cell)) return;
          if (!correct) rejectStar(cell, c);
          else apply((g) => placeLockedStar(g, cell, opts), (stats) => withStarPlaced(stats, true));
          return;
        }
        apply(
          (g) => placeStar(g, cell, opts),
          (stats) => withStarPlaced(stats, correct),
        );
      },
      onStrokeStart: (cell) => {
        stroke.current = { mode: strokeModeFor(snapRef.current.game.marks, cell), changed: false };
        paint(cell);
      },
      onStrokeCell: paint,
      onStrokeEnd: () => {
        stroke.current.changed = false;
      },
    }),
    [apply, paint, opts, puzzle, rejectStar],
  );

  /** Starts the level over: after a solve (replay) or a loss (retry). */
  const replay = useCallback(() => {
    const game = newGame(puzzle);
    commitSnapshot({ game, analysis: analyze(puzzle, game.marks), stats: EMPTY_STATS });
    setResult(null);
    lostRef.current = false;
    setLost(false);
    setFlash(null);
    setRevealed(null);
    timer.current = { accumulated: 0, since: Date.now() };
    setElapsedMs(0);
  }, [puzzle, commitSnapshot]);

  /**
   * Starts this puzzle over and saves the fresh board (so leaving right after still finds this
   * game). In a challenge that gives up the attempt, which costs the streak.
   */
  const restart = useCallback(() => {
    const c = challengeRef.current;
    if (c && !snapRef.current.analysis.solved && !lostRef.current) c.onRestart();
    replay();
    persist();
  }, [replay, persist]);

  /** Gives up a challenge mid-round, losing it (nova challenges, which can't be restarted). */
  const forfeit = useCallback(() => {
    const c = challengeRef.current;
    if (c && !snapRef.current.analysis.solved && !lostRef.current) lose(c);
  }, [lose]);

  return {
    marks: snap.game.marks,
    locked: snap.game.locked,
    analysis: snap.analysis,
    elapsedMs,
    result,
    lost,
    flash,
    revealed,
    /** Play stats so far, including the items this game has used. */
    stats: snap.stats,
    /** Whether `item` has anything left to reveal on this board. */
    canReveal: (item: Item) => pickReveal(item, puzzle, snap.game.marks, snap.game.locked, () => 0) !== null,
    reveal,
    /** Sparks left, when playing a challenge. */
    sparks: challenge ? sparksLeft(snap.stats.wrongStars, challenge.sparks) : undefined,
    handlers,
    canUndo: canUndo(snap.game),
    canRedo: canRedo(snap.game),
    undo: useCallback(() => apply(undo, withUndo), [apply]),
    redo: useCallback(() => apply(redo), [apply]),
    clear: useCallback(() => apply(clearBoard), [apply]),
    replay,
    restart,
    forfeit,
  };
}
