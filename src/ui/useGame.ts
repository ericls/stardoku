import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Mark, SolvedPuzzle } from '@/core/board';
import {
  canRedo,
  canUndo,
  clearBoard,
  GameState,
  newGame,
  PaintMode,
  paintCell,
  placeStar,
  redo,
  strokeModeFor,
  tapCell,
  undo,
} from '@/core/game';
import { analyze, Analysis } from '@/core/rules';
import { EMPTY_STATS, LevelResult, PlayStats, withStarPlaced, withUndo } from '@/core/stats';
import { haptics } from '@/services/haptics';
import { deleteGame, recordSolve, SavedGame, saveGame } from '@/services/storage';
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
}

const SAVE_DELAY_MS = 400;

export interface GameOptions {
  puzzle: SolvedPuzzle;
  /** Progress track the level belongs to (see practiceTrack). */
  track: string;
  level: number;
  saved: SavedGame | null;
  autoX: boolean;
}

export function useGame({ puzzle, track, level, saved, autoX }: GameOptions) {
  const restorable = saved !== null && saved.regions.join() === puzzle.regions.join();
  const [snap, setSnap] = useState<Snapshot>(() => {
    const game = newGame(puzzle, restorable ? (saved.marks as Mark[]) : undefined);
    return { game, analysis: analyze(puzzle, game.marks), stats: restorable ? saved.stats : EMPTY_STATS };
  });
  const snapRef = useRef(snap);
  const [result, setResult] = useState<SolveResult | null>(null);
  const opts = useMemo(() => ({ autoX }), [autoX]);

  // --- Timer: runs while the screen is focused, the app is in the foreground, and unsolved. ---
  const timer = useRef({
    accumulated: restorable ? saved.elapsedMs : 0,
    since: null as number | null,
  });
  const elapsed = useCallback(() => {
    const t = timer.current;
    return t.accumulated + (t.since === null ? 0 : Date.now() - t.since);
  }, []);
  // What the clock shows; refreshed once a second from the timer above.
  const [elapsedMs, setElapsedMs] = useState(() => (restorable ? saved.elapsedMs : 0));

  // --- Persistence ---
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persist = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (snapRef.current.analysis.solved) return;
    saveGame(track, level, {
      regions: [...puzzle.regions],
      marks: [...snapRef.current.game.marks],
      elapsedMs: elapsed(),
      stats: snapRef.current.stats,
    });
  }, [puzzle, track, level, elapsed]);

  const pause = useCallback(() => {
    const t = timer.current;
    if (t.since !== null) {
      t.accumulated += Date.now() - t.since;
      t.since = null;
    }
    persist();
  }, [persist]);
  const resume = useCallback(() => {
    if (timer.current.since === null && !snapRef.current.analysis.solved) timer.current.since = Date.now();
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
  /** Applies a move; `count` updates the play stats, only if the move changed the board. */
  const apply = useCallback(
    (move: (g: GameState) => GameState, count?: (stats: PlayStats) => PlayStats) => {
      const prev = snapRef.current;
      if (prev.analysis.solved) return;
      const game = move(prev.game);
      if (game === prev.game) return;
      const analysis = analyze(puzzle, game.marks);
      const next = { game, analysis, stats: count ? count(prev.stats) : prev.stats };
      snapRef.current = next;
      setSnap(next);

      if (analysis.solved) {
        haptics.success();
        const t = timer.current;
        if (t.since !== null) t.accumulated += Date.now() - t.since;
        t.since = null;
        const solve: LevelResult = { timeMs: t.accumulated, stats: next.stats, completedAt: Date.now() };
        if (saveTimer.current) clearTimeout(saveTimer.current);
        deleteGame(track, level);
        recordSolve(track, level, solve).then((progress) => {
          const best = progress[track]?.[level]?.best ?? solve;
          setResult({ timeMs: solve.timeMs, bestMs: best.timeMs, newBest: best.completedAt === solve.completedAt });
        });
        return;
      }

      if (analysis.violationCount > prev.analysis.violationCount) haptics.conflict();
      else if (analysis.starCount > prev.analysis.starCount) haptics.star();
      else haptics.selection();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(persist, SAVE_DELAY_MS);
    },
    [puzzle, track, level, persist],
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
      onLongPress: (cell) =>
        apply(
          (g) => placeStar(g, cell, opts),
          (stats) => withStarPlaced(stats, puzzle.solution[Math.floor(cell / puzzle.size)] === cell % puzzle.size),
        ),
      onStrokeStart: (cell) => {
        stroke.current = { mode: strokeModeFor(snapRef.current.game.marks, cell), changed: false };
        paint(cell);
      },
      onStrokeCell: paint,
      onStrokeEnd: () => {
        stroke.current.changed = false;
      },
    }),
    [apply, paint, opts, puzzle],
  );

  const replay = useCallback(() => {
    const game = newGame(puzzle);
    const next = { game, analysis: analyze(puzzle, game.marks), stats: EMPTY_STATS };
    snapRef.current = next;
    setSnap(next);
    setResult(null);
    timer.current = { accumulated: 0, since: Date.now() };
    setElapsedMs(0);
  }, [puzzle]);

  return {
    marks: snap.game.marks,
    analysis: snap.analysis,
    elapsedMs,
    result,
    handlers,
    canUndo: canUndo(snap.game),
    canRedo: canRedo(snap.game),
    undo: useCallback(() => apply(undo, withUndo), [apply]),
    redo: useCallback(() => apply(redo), [apply]),
    clear: useCallback(() => apply(clearBoard), [apply]),
    replay,
  };
}
