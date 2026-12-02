import { Item } from './items';

/**
 * What a player did while solving a level. Nothing is scored yet; these are recorded (and saved
 * with in-progress games, so leaving a level can't wipe them) so that scoring, penalties for wrong
 * stars, or star ratings can be added later without changing the save format.
 */
export interface PlayStats {
  /** Stars placed (each long-press that put a star down), right or wrong. */
  starsPlaced: number;
  /** Stars placed on a cell that isn't part of the solution. */
  wrongStars: number;
  /** Times the player pressed Undo. */
  undos: number;
  /** Items used: stars revealed and cells crossed out (see items.ts). */
  starReveals: number;
  crossOuts: number;
}

export const EMPTY_STATS: PlayStats = { starsPlaced: 0, wrongStars: 0, undos: 0, starReveals: 0, crossOuts: 0 };

export function withStarPlaced(stats: PlayStats, correct: boolean): PlayStats {
  return {
    ...stats,
    starsPlaced: stats.starsPlaced + 1,
    wrongStars: stats.wrongStars + (correct ? 0 : 1),
  };
}

export function withUndo(stats: PlayStats): PlayStats {
  return { ...stats, undos: stats.undos + 1 };
}

export function withItemUsed(stats: PlayStats, item: Item): PlayStats {
  return item === 'starReveal' ? { ...stats, starReveals: stats.starReveals + 1 } : { ...stats, crossOuts: stats.crossOuts + 1 };
}

/** Reads stats from saved JSON, tolerating missing or malformed fields (e.g. older saves). */
export function parseStats(value: unknown): PlayStats {
  const v = (value ?? {}) as Partial<Record<keyof PlayStats, unknown>>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return {
    starsPlaced: n(v.starsPlaced),
    wrongStars: n(v.wrongStars),
    undos: n(v.undos),
    starReveals: n(v.starReveals),
    crossOuts: n(v.crossOuts),
  };
}

/** One completed attempt at a level. */
export interface LevelResult {
  timeMs: number;
  stats: PlayStats;
  /** When it was solved (ms since epoch). */
  completedAt: number;
  /** Points earned (story mode's current level only; see scoring.ts). */
  score?: number;
}

/**
 * Everything kept about a level the player has solved. `first` is kept because scoring schemes
 * usually judge the first clear; `best` is the fastest.
 */
export interface LevelRecord {
  first: LevelResult;
  best: LevelResult;
  solves: number;
}

export function withResult(record: LevelRecord | undefined, result: LevelResult): LevelRecord {
  if (!record) return { first: result, best: result, solves: 1 };
  return {
    first: record.first,
    best: result.timeMs < record.best.timeMs ? result : record.best,
    solves: record.solves + 1,
  };
}
