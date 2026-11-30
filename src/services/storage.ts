import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty, isDifficulty } from '@/core/difficulty';

/**
 * Local persistence for settings and progress. Everything lives on the device, so the app works
 * fully offline. Values are versioned JSON so a future sync layer (accounts, cloud saves) can wrap
 * these functions without changing callers.
 */

const KEY_SETTINGS = 'stardoku:v1:settings';
const KEY_PROGRESS = 'stardoku:v1:progress';
const gameKey = (track: string, level: number) => `stardoku:v1:game:${track}:${level}`;

/**
 * A track is one sequence of levels with its own progress, e.g. `practice:hard:8`. Story mode
 * will add its own tracks (e.g. per chapter) without touching the storage format.
 */
export function practiceTrack(difficulty: Difficulty, size: number): string {
  return `practice:${difficulty}:${size}`;
}

export interface Settings {
  haptics: boolean;
  autoX: boolean;
  /** Draw a distinct pattern in each region, so regions don't rely on color alone. */
  patterns: boolean;
  /** Last difficulty picked in practice mode. */
  practiceDifficulty: Difficulty;
}

export const DEFAULT_SETTINGS: Settings = {
  haptics: true,
  autoX: false,
  patterns: false,
  practiceDifficulty: 'easy',
};

/** Best solve time in ms, keyed by track then level. */
export type Progress = Record<string, Record<string, number>>;

export interface SavedGame {
  /** The region map the marks belong to; a save for a different map is ignored. */
  regions: number[];
  marks: number[];
  elapsedMs: number;
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw == null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the game keeps working, it just won't be remembered.
  }
}

export async function loadSettings(): Promise<Settings> {
  const settings = { ...DEFAULT_SETTINGS, ...(await readJson<Partial<Settings>>(KEY_SETTINGS)) };
  if (!isDifficulty(settings.practiceDifficulty)) settings.practiceDifficulty = DEFAULT_SETTINGS.practiceDifficulty;
  return settings;
}

export function saveSettings(settings: Settings): Promise<void> {
  return writeJson(KEY_SETTINGS, settings);
}

export async function loadProgress(): Promise<Progress> {
  return (await readJson<Progress>(KEY_PROGRESS)) ?? {};
}

/** Records a solve and returns the updated progress. Keeps the faster time if solved before. */
export async function recordSolve(track: string, level: number, timeMs: number): Promise<Progress> {
  const progress = await loadProgress();
  const byTrack = { ...progress[track] };
  const prev = byTrack[level];
  byTrack[level] = prev === undefined ? timeMs : Math.min(prev, timeMs);
  const next = { ...progress, [track]: byTrack };
  await writeJson(KEY_PROGRESS, next);
  return next;
}

export function loadGame(track: string, level: number): Promise<SavedGame | null> {
  return readJson<SavedGame>(gameKey(track, level));
}

export function saveGame(track: string, level: number, game: SavedGame): Promise<void> {
  return writeJson(gameKey(track, level), game);
}

export async function deleteGame(track: string, level: number): Promise<void> {
  try {
    await AsyncStorage.removeItem(gameKey(track, level));
  } catch {
    // Ignore: a stale save is harmless and gets overwritten on the next play.
  }
}

/** First level of a track the player hasn't solved yet. */
export function nextLevel(progress: Progress, track: string): number {
  const solved = progress[track] ?? {};
  let level = 1;
  while (solved[level] !== undefined) level++;
  return level;
}
