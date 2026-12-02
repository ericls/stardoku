import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty, isDifficulty } from '@/core/difficulty';
import { MAX_SIZE, MIN_SIZE } from '@/core/generator';
import { Inventory, parseInventory } from '@/core/items';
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
const KEY_PRACTICE_GAME = 'stardoku:v2:practice-game';
const KEY_PRACTICE_STATS = 'stardoku:v2:practice-stats';
const KEY_ITEMS = 'stardoku:v1:items';
const gameKey = (track: string, level: number) => `stardoku:v1:game:${track}:${level}`;
const KEY_PREFIX = 'stardoku:';

export interface Settings {
  haptics: boolean;
  autoX: boolean;
  /** Draw a distinct pattern in each region, so regions don't rely on color alone. */
  patterns: boolean;
  /** Light or dark theme, or follow the system. */
  appearance: Appearance;
  /** Reduced or normal motion, or follow the system's reduce-motion setting. */
  motion: Motion;
  /** How region borders are drawn; with no cell gap, the lines between cells follow it too. */
  regionBorders: RegionBorders;
  /** Space between cells: none draws cells edge to edge with grid lines, small shows them as tiles. */
  cellGap: CellGap;
  /** Last difficulty and board size picked for a new practice game. */
  practiceDifficulty: Difficulty;
  practiceSize: number;
}

export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const MOTIONS = ['system', 'reduced', 'normal'] as const;
export type Motion = (typeof MOTIONS)[number];

export const REGION_BORDERS = ['bold', 'light', 'hidden'] as const;
export type RegionBorders = (typeof REGION_BORDERS)[number];

export const CELL_GAPS = ['none', 'small'] as const;
export type CellGap = (typeof CELL_GAPS)[number];

export const DEFAULT_SETTINGS: Settings = {
  haptics: true,
  autoX: false,
  patterns: false,
  appearance: 'system',
  motion: 'system',
  regionBorders: 'bold',
  cellGap: 'none',
  practiceDifficulty: 'easy',
  practiceSize: 6,
};

/**
 * A track is one sequence of levels with its own progress. Story mode is the only one now; new
 * modes can add tracks without touching the storage format.
 */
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
  if (!isBoardSize(settings.practiceSize)) settings.practiceSize = DEFAULT_SETTINGS.practiceSize;
  if (!APPEARANCES.includes(settings.appearance)) settings.appearance = DEFAULT_SETTINGS.appearance;
  if (!MOTIONS.includes(settings.motion)) settings.motion = DEFAULT_SETTINGS.motion;
  if (!REGION_BORDERS.includes(settings.regionBorders)) settings.regionBorders = DEFAULT_SETTINGS.regionBorders;
  if (!CELL_GAPS.includes(settings.cellGap)) settings.cellGap = DEFAULT_SETTINGS.cellGap;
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

/** The player's story-mode items (practice games don't use them). Never saved yet: a fresh start. */
export async function loadInventory(): Promise<Inventory> {
  return parseInventory(await readJson<unknown>(KEY_ITEMS));
}

export function saveInventory(inventory: Inventory): Promise<void> {
  return writeJson(KEY_ITEMS, inventory);
}

/**
 * Bumped by eraseProgress. A GameStorage remembers the generation it was made in and stops writing
 * once it's stale, so a game that was open during the erase can't save itself back (games save
 * when they lose focus or unmount).
 */
let generation = 0;

/**
 * Erases all progress: solved levels and their times, the story score and streak, saved games,
 * practice stats and items (back to the starting set). Settings are kept. Removes every key of ours, including older versions' keys.
 */
export async function eraseProgress(): Promise<void> {
  generation++;
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(KEY_PREFIX) && key !== KEY_SETTINGS));
  } catch {
    // Storage unavailable: there's nothing we could erase anyway.
  }
}

const erasedSince = (since: number) => () => generation !== since;

function isBoardSize(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= MIN_SIZE && (value as number) <= MAX_SIZE;
}

/**
 * Where a game saves its progress and records a solve. Each mode supplies one, so the game screen
 * doesn't need to know whether it's a story level or a practice game.
 */
export interface GameStorage {
  save(game: SavedGame): void;
  clear(): void;
  /** Records a solve; returns the best time to show next to this one. */
  recordSolve(result: LevelResult): Promise<{ bestMs: number; newBest: boolean }>;
}

export function storyStorage(level: number): GameStorage {
  const erased = erasedSince(generation);
  return {
    save: (game) => {
      if (!erased()) void saveGame(STORY_TRACK, level, game);
    },
    clear: () => {
      if (!erased()) void deleteGame(STORY_TRACK, level);
    },
    recordSolve: async (result) => {
      if (erased()) return { bestMs: result.timeMs, newBest: false };
      const progress = await recordSolve(STORY_TRACK, level, result);
      const best = progress[STORY_TRACK]?.[level]?.best ?? result;
      return { bestMs: best.timeMs, newBest: best.completedAt === result.completedAt };
    },
  };
}

// --- Practice: one ongoing game at a time, like Minesweeper. ---

/** The practice game in progress, including its puzzle, so it can be continued as is. */
export interface PracticeGame extends SavedGame {
  difficulty: Difficulty;
  size: number;
  seed: number;
  solution: number[];
}

/** Wins and best time per difficulty and board size. */
export interface PracticeRecord {
  wins: number;
  bestMs: number;
}
export type PracticeStats = Record<string, PracticeRecord>;

export function practiceKey(difficulty: Difficulty, size: number): string {
  return `${difficulty}:${size}`;
}

export async function loadPracticeGame(): Promise<PracticeGame | null> {
  const g = await readJson<PracticeGame>(KEY_PRACTICE_GAME);
  if (!g || !isDifficulty(g.difficulty) || !isBoardSize(g.size)) return null;
  const cells = g.size * g.size;
  if (g.regions?.length !== cells || g.marks?.length !== cells || g.solution?.length !== g.size) return null;
  return { ...g, stats: parseStats(g.stats) };
}

export function savePracticeGame(game: PracticeGame): Promise<void> {
  return writeJson(KEY_PRACTICE_GAME, game);
}

export async function clearPracticeGame(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY_PRACTICE_GAME);
  } catch {
    // Ignore: the next new game overwrites it.
  }
}

export async function loadPracticeStats(): Promise<PracticeStats> {
  return (await readJson<PracticeStats>(KEY_PRACTICE_STATS)) ?? {};
}

export async function recordPracticeWin(
  difficulty: Difficulty,
  size: number,
  timeMs: number,
): Promise<PracticeRecord & { newBest: boolean }> {
  const stats = await loadPracticeStats();
  const key = practiceKey(difficulty, size);
  const prev = stats[key];
  const record = { wins: (prev?.wins ?? 0) + 1, bestMs: prev ? Math.min(prev.bestMs, timeMs) : timeMs };
  await writeJson(KEY_PRACTICE_STATS, { ...stats, [key]: record });
  return { ...record, newBest: !prev || timeMs < prev.bestMs };
}

/** Storage for the ongoing practice game: one slot, plus win stats per difficulty and size. */
export function practiceStorage(game: Pick<PracticeGame, 'difficulty' | 'size' | 'seed' | 'solution'>): GameStorage {
  // Only the puzzle's identity: `game` may be a whole saved game, whose marks are out of date.
  const { difficulty, size, seed, solution } = game;
  const erased = erasedSince(generation);
  return {
    save: (saved) => {
      if (!erased()) void savePracticeGame({ ...saved, difficulty, size, seed, solution });
    },
    clear: () => {
      if (!erased()) void clearPracticeGame();
    },
    recordSolve: async (result) => {
      if (erased()) return { bestMs: result.timeMs, newBest: false };
      const record = await recordPracticeWin(difficulty, size, result.timeMs);
      return { bestMs: record.bestMs, newBest: record.newBest };
    },
  };
}
