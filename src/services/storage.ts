import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty, isDifficulty } from '@/core/difficulty';
import { parseStoryScore, scoreLoss, scoreSolve, SolveBonus, StoryScore } from '@/core/scoring';
import { LevelRecord, LevelResult, parseStats, PlayStats, withResult } from '@/core/stats';

/**
 * Local persistence for settings and progress. Everything lives on the device, so the app works
 * fully offline. Values are versioned JSON so a future sync layer (accounts, cloud saves) can wrap
 * these functions without changing callers.
 */

const KEY_SETTINGS = 'stardoku:v1:settings';
// v2: per-level records (first/best result with play stats) instead of a bare best time.
const KEY_PROGRESS = 'stardoku:v2:progress';
const KEY_STORY_SCORE = 'stardoku:v2:story-score';
const gameKey = (track: string, level: number) => `stardoku:v1:game:${track}:${level}`;

/**
 * A track is one sequence of levels with its own progress, e.g. `practice:hard:8` or `story`.
 * New modes add tracks without touching the storage format.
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

export const STORY_TRACK = 'story';

/** What the player has solved: a record per level, keyed by track then level. */
export type Progress = Record<string, Record<string, LevelRecord>>;

export interface SavedGame {
  /** The region map the marks belong to; a save for a different map is ignored. */
  regions: number[];
  marks: number[];
  /** Locked cells (challenges), see GameState.locked. */
  locked?: number[];
  elapsedMs: number;
  /** Play stats so far, so leaving and coming back doesn't reset them. */
  stats: PlayStats;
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

/** Records a solve and returns the updated progress (first clear, fastest clear, solve count). */
export async function recordSolve(track: string, level: number, result: LevelResult): Promise<Progress> {
  const progress = await loadProgress();
  const byTrack = { ...progress[track] };
  byTrack[level] = withResult(byTrack[level], result);
  const next = { ...progress, [track]: byTrack };
  await writeJson(KEY_PROGRESS, next);
  return next;
}

export async function loadGame(track: string, level: number): Promise<SavedGame | null> {
  const saved = await readJson<SavedGame>(gameKey(track, level));
  return saved && { ...saved, stats: parseStats(saved.stats) };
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

export async function loadStoryScore(): Promise<StoryScore> {
  return parseStoryScore(await readJson<unknown>(KEY_STORY_SCORE));
}

/** Scores a solve of the current story level and saves the new total and multiplier. */
export async function applyStorySolve(sparks: number): Promise<SolveBonus> {
  const { score, bonus } = scoreSolve(await loadStoryScore(), sparks);
  await writeJson(KEY_STORY_SCORE, score);
  return bonus;
}

/** Records a lost story level: the multiplier and streak reset. */
export async function applyStoryLoss(): Promise<StoryScore> {
  const score = scoreLoss(await loadStoryScore());
  await writeJson(KEY_STORY_SCORE, score);
  return score;
}
