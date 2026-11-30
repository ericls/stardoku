/** Below this cell size, give up side margin to make the board bigger. */
const COMFORTABLE_CELL = 44;
/** Largest cell size worth using; beyond this the board just looks oversized. */
const MAX_CELL = 72;
const MIN_GUTTER = 8;
const MAX_GUTTER = 20;

export interface BoardLayout {
  cell: number;
  board: number;
  gutter: number;
}

/**
 * Sizes the board for an N×N puzzle within the space available. Every size is playable on every
 * screen; when cells would be smaller than comfortable, the side gutter shrinks (down to 8pt)
 * so the board gets as much width as possible.
 */
export function boardLayout(size: number, availableWidth: number, availableHeight: number): BoardLayout {
  const widthFor = (gutter: number) => Math.min(availableWidth - gutter * 2, availableHeight);
  let gutter = MAX_GUTTER;
  while (gutter > MIN_GUTTER && widthFor(gutter) / size < COMFORTABLE_CELL) gutter--;
  const cell = Math.max(1, Math.min(MAX_CELL, Math.floor(widthFor(gutter) / size)));
  return { cell, board: cell * size, gutter };
}
