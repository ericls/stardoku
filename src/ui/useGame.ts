import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Mark } from '@/core/board';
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
import { GeneratedPuzzle } from '@/core/generator';
import { analyze, Analysis } from '@/core/rules';
import { haptics } from '@/services/haptics';
import { deleteGame, recordSolve, SavedGame, saveGame } from '@/services/storage';
import { BoardHandlers } from './gesture';

interface Snapshot {
  game: GameState;
  analysis: Analysis;
}

export interface SolveResult {
  timeMs: number;
  bestMs: number;
  newBest: boolean;
}

const SAVE_DELAY_MS = 400;

export interface GameOptions {
  puzzle: GeneratedPuzzle;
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
    return { game, analysis: analyze(puzzle, game.marks) };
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
  const apply = useCallback(
    (move: (g: GameState) => GameState) => {
      const prev = snapRef.current;
      if (prev.analysis.solved) return;
      const game = move(prev.game);
      if (game === prev.game) return;
      const analysis = analyze(puzzle, game.marks);
      const next = { game, analysis };
      snapRef.current = next;
      setSnap(next);

      if (analysis.solved) {
        haptics.success();
        const t = timer.current;
        if (t.since !== null) t.accumulated += Date.now() - t.since;
        t.since = null;
        const timeMs = t.accumulated;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        deleteGame(track, level);
        recordSolve(track, level, timeMs).then((progress) => {
          const bestMs = progress[track]?.[level] ?? timeMs;
          setResult({ timeMs, bestMs, newBest: bestMs === timeMs });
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
      onLongPress: (cell) => apply((g) => placeStar(g, cell, opts)),
      onStrokeStart: (cell) => {
        stroke.current = { mode: strokeModeFor(snapRef.current.game.marks, cell), changed: false };
        paint(cell);
      },
      onStrokeCell: paint,
      onStrokeEnd: () => {
        stroke.current.changed = false;
      },
    }),
    [apply, paint, opts],
  );

  const replay = useCallback(() => {
    const game = newGame(puzzle);
    const next = { game, analysis: analyze(puzzle, game.marks) };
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
    undo: useCallback(() => apply(undo), [apply]),
    redo: useCallback(() => apply(redo), [apply]),
    clear: useCallback(() => apply(clearBoard), [apply]),
    replay,
  };
}
