/**
 * Builds the 200 story levels from the plan in src/core/storyPlan.ts and writes them to
 * src/story/levels.json, which ships with the app. Story levels are fixed data, not generated on
 * the device, so every player gets the same puzzles and later generator changes can't alter them.
 *
 * Deterministic: seeds and attempt budgets are fixed, so re-running produces the same file.
 * Run with `pnpm build:story` (takes a few minutes, mostly the milestone boards).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIFFICULTIES } from '../src/core/difficulty';
import { fixedRegionsFeasible, generate, GeneratedPuzzle, MAX_SIZE } from '../src/core/generator';
import { NumberBoard, numberLayouts, starBoard } from '../src/core/glyphs';
import { hashSeed } from '../src/core/rng';
import { storyPlan, StoryLevelSpec } from '../src/core/storyPlan';
import { encodeStoryLevel, StoryLevelData } from '../src/story/format';

const SALT = 0x5707;
/** Candidates generated per regular level; the plan's effort picks one of them. */
const CANDIDATES = 8;
/** Attempts per board size when searching for a milestone board. */
// Most attempts are rejected within a fraction of a millisecond (see fixedStarsLocked), so these
// budgets cost seconds; a good board turns up a few times per thousand attempts.
const MILESTONE_ATTEMPTS: Record<number, number> = { 7: 20000, 8: 20000, 9: 30000, 10: 40000, 11: 40000 };

function regularLevel(spec: StoryLevelSpec): GeneratedPuzzle {
  const candidates: GeneratedPuzzle[] = [];
  for (let i = 0; i < CANDIDATES; i++) {
    candidates.push(generate({ size: spec.size, seed: hashSeed(SALT, spec.level, i), difficulty: spec.difficulty })!);
  }
  candidates.sort((a, b) => a.effort - b.effort);
  return candidates[Math.round(spec.effort * (CANDIDATES - 1))];
}

type Drawn = { puzzle: GeneratedPuzzle; strokes: number[]; shape: 'number' | 'star' };

/**
 * Best milestone board: its regions spell the level number, or, if the number can't be drawn
 * (e.g. 80: with the slanted 8, the digits' and holes' stars are forced to touch), a big star.
 * Prefers hard; otherwise the toughest medium (then easy).
 */
function milestoneLevel(spec: StoryLevelSpec): Drawn | null {
  const sizes = [spec.size, spec.size + 1].filter((s) => s <= MAX_SIZE);
  const layouts = (make: (size: number) => NumberBoard[]) =>
    sizes.flatMap((size) =>
      make(size)
        .filter((board) => fixedRegionsFeasible(size, board.fixed))
        .map((board) => ({ size, board })),
    );
  let found = search(spec, layouts((size) => numberLayouts(spec.level, size)), 'number');
  if (!found) found = search(spec, layouts((size) => [starBoard(size)].filter((b) => b !== null)), 'star');
  return found;
}

function search(spec: StoryLevelSpec, layouts: { size: number; board: NumberBoard }[], shape: Drawn['shape']): Drawn | null {
  let best: Drawn | null = null;
  const rank = (p: GeneratedPuzzle) => DIFFICULTIES.indexOf(p.difficulty) * 1000 + p.effort;
  for (const { size, board } of layouts) {
    for (let i = 0; i < MILESTONE_ATTEMPTS[size]; i++) {
      const puzzle = generate({ size, seed: hashSeed(SALT, spec.level, size, i), fixed: board.fixed, maxAttempts: 1 });
      if (!puzzle) continue;
      if (!best || rank(puzzle) > rank(best.puzzle)) best = { puzzle, strokes: board.strokes, shape };
      if (puzzle.difficulty === 'hard') return best;
    }
  }
  return best;
}

const levels: StoryLevelData[] = [];
const started = Date.now();
for (const spec of storyPlan()) {
  const t = Date.now();
  // A milestone with neither a number nor a star board falls back to a regular hard level.
  const drawn = spec.milestone ? milestoneLevel(spec) : null;
  const puzzle = drawn?.puzzle ?? regularLevel(spec);
  levels.push(encodeStoryLevel(spec.level, puzzle, drawn?.strokes));
  const note = !spec.milestone
    ? ''
    : !drawn
      ? '  milestone: no drawable board, regular hard level'
      : `  milestone: ${drawn.shape}${puzzle.difficulty === 'hard' ? '' : `, planned hard, got ${puzzle.difficulty}`}`;
  console.log(
    `level ${String(spec.level).padStart(3)}  ${puzzle.size}x${puzzle.size}  ${puzzle.difficulty.padEnd(6)}  effort ${String(puzzle.effort).padStart(3)}  ${Date.now() - t}ms${note}`,
  );
}

const out = join(__dirname, '..', 'src', 'story', 'levels.json');
writeFileSync(out, JSON.stringify({ version: 1, levels }) + '\n');
console.log(`wrote ${levels.length} levels to ${out} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
