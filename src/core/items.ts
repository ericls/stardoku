import { attackedCells, isX, Mark, Marks, SolvedPuzzle } from './board';
import { randInt, Rng } from './rng';

/**
 * Items: one-shot helpers, each revealing one cell of the solution, picked by the game:
 * - starReveal: a cell that holds a star;
 * - crossOut: a cell that should be crossed out.
 * A revealed cell is locked (see GameState.locked), so undo, clear and drags can't take it back.
 *
 * Story mode draws on one saved inventory that lasts between levels. Practice has no inventory:
 * every practice game starts with STARTING_ITEMS of each (see itemsLeftInGame).
 */
export const ITEMS = ['starReveal', 'crossOut'] as const;
export type Item = (typeof ITEMS)[number];

export type Inventory = Record<Item, number>;

/** What a new player's story inventory starts with, and what each practice game gets. */
export const STARTING_ITEMS = 3;

export const INITIAL_INVENTORY: Inventory = { starReveal: STARTING_ITEMS, crossOut: STARTING_ITEMS };

/** Reads a saved inventory, tolerating missing or malformed fields (a missing count is a fresh start). */
export function parseInventory(value: unknown): Inventory {
  const v = (value ?? {}) as Partial<Record<Item, unknown>>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : STARTING_ITEMS);
  return { starReveal: n(v.starReveal), crossOut: n(v.crossOut) };
}

/**
 * What's left of a game's own allowance (practice), from the items its play stats say were used.
 * Those stats are saved with the game, so continuing a game doesn't refill it.
 */
export function itemsLeftInGame(used: { starReveals: number; crossOuts: number }): Inventory {
  return {
    starReveal: Math.max(0, STARTING_ITEMS - used.starReveals),
    crossOut: Math.max(0, STARTING_ITEMS - used.crossOuts),
  };
}

/** The inventory after using one `item`, or null if there's none left. */
export function spendItem(inventory: Inventory, item: Item): Inventory | null {
  if (inventory[item] <= 0) return null;
  return { ...inventory, [item]: inventory[item] - 1 };
}

function isSolutionCell(puzzle: SolvedPuzzle, i: number): boolean {
  return puzzle.solution[Math.floor(i / puzzle.size)] === i % puzzle.size;
}

/** A random cell from the first non-empty tier: earlier tiers are the more useful reveals. */
function pick(tiers: number[][], rng: Rng): number | null {
  const best = tiers.find((t) => t.length > 0);
  return best ? best[randInt(rng, best.length)] : null;
}

/**
 * The cell `item` would reveal, or null when there's nothing left to reveal. `locked` cells are
 * already settled and never picked.
 */
export function pickReveal(item: Item, puzzle: SolvedPuzzle, marks: Marks, locked: Marks, rng: Rng = Math.random): number | null {
  return item === 'starReveal' ? pickStar(puzzle, marks, locked, rng) : pickCross(puzzle, marks, locked, rng);
}

/**
 * A solution cell without a star. Prefers one whose row, column and region have no star at all,
 * so the reveal opens up new ground rather than confirming what's on the board.
 */
function pickStar(puzzle: SolvedPuzzle, marks: Marks, locked: Marks, rng: Rng): number | null {
  const { size, regions } = puzzle;
  const rows = new Set<number>();
  const cols = new Set<number>();
  const regs = new Set<number>();
  marks.forEach((m, i) => {
    if (m !== Mark.Star) return;
    rows.add(Math.floor(i / size));
    cols.add(i % size);
    regs.add(regions[i]);
  });
  const fresh: number[] = [];
  const rest: number[] = [];
  puzzle.solution.forEach((c, r) => {
    const i = r * size + c;
    if (marks[i] === Mark.Star || locked[i] !== Mark.Empty) return;
    (rows.has(r) || cols.has(c) || regs.has(regions[i]) ? rest : fresh).push(i);
  });
  return pick([fresh, rest], rng);
}

/**
 * A cell that isn't in the solution and isn't crossed out yet. Prefers empty cells the correct
 * stars on the board don't already rule out (those the player could cross off at a glance), then
 * any empty cell, then a misplaced star.
 */
function pickCross(puzzle: SolvedPuzzle, marks: Marks, locked: Marks, rng: Rng): number | null {
  const ruledOut = new Set<number>();
  marks.forEach((m, i) => {
    if (m === Mark.Star && isSolutionCell(puzzle, i)) for (const j of attackedCells(puzzle, i)) ruledOut.add(j);
  });
  const hidden: number[] = [];
  const obvious: number[] = [];
  const wrongStars: number[] = [];
  marks.forEach((m, i) => {
    if (isX(m) || locked[i] !== Mark.Empty || isSolutionCell(puzzle, i)) return;
    if (m === Mark.Star) wrongStars.push(i);
    else (ruledOut.has(i) ? obvious : hidden).push(i);
  });
  return pick([hidden, obvious, wrongStars], rng);
}
