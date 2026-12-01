import { useEffect, useState } from 'react';

/**
 * The board's entrance. Normally the cells pop in as a wave from the top-left corner, then the
 * lines and marks fade in. With reduced motion nothing moves: the whole board fades in instead.
 */

/** Time for the wave to cross the board, from the first cell starting to the last. */
const WAVE_MS = 420;
/** Time for one cell to grow in. */
const CELL_MS = 360;
const FADE_MS = 380;
/** When lines and marks start fading in, as a fraction of the intro. */
const DETAIL_START = 0.55;

export function introDuration(reduceMotion: boolean): number {
  return reduceMotion ? FADE_MS : WAVE_MS + CELL_MS;
}

/** Ease out with a slight overshoot, so cells settle into place. */
function easeOutBack(p: number): number {
  const c = 1.2;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A cell's scale at intro progress `t` (0..1): diagonals start one after another. */
export function cellScale(t: number, row: number, col: number, size: number): number {
  const total = WAVE_MS + CELL_MS;
  const diagonals = Math.max(1, 2 * size - 2);
  const start = ((row + col) / diagonals) * WAVE_MS;
  const p = clamp01((t * total - start) / CELL_MS);
  return p <= 0 ? 0 : p >= 1 ? 1 : easeOutBack(p);
}

/** Opacity of the whole board at intro progress `t`, with reduced motion (eased fade). */
export function fadeOpacity(t: number): number {
  return 1 - (1 - clamp01(t)) ** 2;
}

/** Opacity of everything drawn over the cells (lines, patterns, marks) at intro progress `t`. */
export function detailOpacity(t: number): number {
  return clamp01((t - DETAIL_START) / (1 - DETAIL_START));
}

/**
 * Intro progress for the board showing `puzzle`, from 0 to 1. Restarts when the puzzle changes,
 * and waits (at 0) until the reduced-motion preference is known.
 */
export function useIntro(puzzle: unknown, reduceMotion: boolean | null): number {
  const [state, setState] = useState({ puzzle, t: 0 });
  const known = reduceMotion !== null;
  const duration = introDuration(reduceMotion === true);

  useEffect(() => {
    if (!known) return;
    let start: number | undefined;
    let frame = requestAnimationFrame(function tick(now) {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      setState({ puzzle, t });
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
    // Only a new puzzle (or learning the preference) starts the intro; a preference change
    // mid-game doesn't replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle, known]);

  return state.puzzle === puzzle ? state.t : 0;
}
