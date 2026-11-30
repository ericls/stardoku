import { DIFFICULTIES, Difficulty } from './difficulty';
import { GeneratedPuzzle, generatePuzzle } from './generator';
import { hashSeed } from './rng';

/**
 * Each (difficulty, size, level) always maps to the same puzzle, so practice levels work
 * offline with no puzzle files.
 */
export function levelSeed(difficulty: Difficulty, size: number, level: number): number {
  return hashSeed(0x51a7d0c0, DIFFICULTIES.indexOf(difficulty), size, level);
}

const cache = new Map<string, GeneratedPuzzle>();

export function puzzleForLevel(difficulty: Difficulty, size: number, level: number): GeneratedPuzzle {
  const key = `${difficulty}:${size}:${level}`;
  let puzzle = cache.get(key);
  if (!puzzle) {
    puzzle = generatePuzzle(size, levelSeed(difficulty, size, level), difficulty);
    if (cache.size > 32) cache.clear();
    cache.set(key, puzzle);
  }
  return puzzle;
}
