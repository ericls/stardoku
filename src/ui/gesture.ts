/** Board-space geometry for the single gesture handler. Pure functions, unit-tested. */

/** Cell under a point in board coordinates, or -1 when outside the board. */
export function cellAt(size: number, cell: number, x: number, y: number): number {
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  if (col < 0 || row < 0 || col >= size || row >= size) return -1;
  return row * size + col;
}

/**
 * Cells on the straight line from `from` to `to`, excluding `from`. A quick flick can skip
 * several cells between two move events; walking the line keeps the painted stroke unbroken.
 */
export function cellsBetween(size: number, from: number, to: number): number[] {
  let r = Math.floor(from / size);
  let c = from % size;
  const r1 = Math.floor(to / size);
  const c1 = to % size;
  const dr = Math.abs(r1 - r);
  const dc = Math.abs(c1 - c);
  const sr = r < r1 ? 1 : -1;
  const sc = c < c1 ? 1 : -1;
  let err = dc - dr;
  const out: number[] = [];
  while (r !== r1 || c !== c1) {
    const e2 = err * 2;
    if (e2 > -dr) {
      err -= dr;
      c += sc;
    }
    if (e2 < dc) {
      err += dc;
      r += sr;
    }
    out.push(r * size + c);
  }
  return out;
}

export interface BoardHandlers {
  onTap(cell: number): void;
  onLongPress(cell: number): void;
  /** A drag began on `cell`; it should be painted too. */
  onStrokeStart(cell: number): void;
  onStrokeCell(cell: number): void;
  onStrokeEnd(): void;
}

/** Visual feedback while a touch is turning into a long-press (a star "charging" under the finger). */
export interface HoldPreview {
  /** Start showing the preview on `cell`; the star lands after `durationMs` unless hidden first. */
  show(cell: number, durationMs: number): void;
  hide(): void;
}

export interface GestureTarget {
  size: number;
  cell: number;
  disabled: boolean;
  handlers: BoardHandlers;
  preview?: HoldPreview;
}

/** Hold this long to place a star. */
export const LONG_PRESS_MS = 450;
/**
 * A touch held this long stops being a tap and becomes a hold: the star preview appears, and
 * lifting the finger before LONG_PRESS_MS cancels without doing anything.
 */
export const HOLD_START_MS = 150;
/** Finger travel (pt) allowed before a touch counts as a drag rather than a tap. */
export const DRAG_SLOP = 6;

/**
 * Turns raw pointer positions (board coordinates) into tap, long-press and drag-stroke events.
 * - Lift within HOLD_START_MS, without dragging to another cell: tap.
 * - Keep holding: the star preview shows. Lift before LONG_PRESS_MS to back out (nothing
 *   happens); hold on to place the star (long-press). The rest of that touch is ignored.
 * - Move past the slop into another cell (at any point before the long-press): a stroke over
 *   the start cell and every cell crossed.
 */
export class BoardGesture {
  private phase: 'idle' | 'pending' | 'holding' | 'drag' = 'idle';
  private start = -1;
  private last = -1;
  private downX = 0;
  private downY = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  private target: GestureTarget | null = null;

  /** Called after every render with the board's latest geometry and handlers. */
  update(target: GestureTarget): void {
    this.target = target;
  }

  get enabled(): boolean {
    return this.target !== null && !this.target.disabled;
  }

  private current(): GestureTarget {
    if (!this.target) throw new Error('BoardGesture used before update()');
    return this.target;
  }

  /** True while a touch is in progress that the board should keep (not hand to a parent). */
  get active(): boolean {
    return this.phase !== 'idle';
  }

  down(x: number, y: number): void {
    this.clearTimers();
    const { size, cell } = this.current();
    const start = cellAt(size, cell, x, y);
    this.start = this.last = start;
    this.downX = x;
    this.downY = y;
    this.phase = start === -1 ? 'idle' : 'pending';
    if (start === -1) return;
    this.timers.push(
      setTimeout(() => {
        if (this.phase !== 'pending') return;
        this.phase = 'holding';
        this.current().preview?.show(start, LONG_PRESS_MS - HOLD_START_MS);
      }, HOLD_START_MS),
      setTimeout(() => {
        if (this.phase !== 'holding') return;
        this.phase = 'idle';
        const { handlers, preview } = this.current();
        preview?.hide();
        handlers.onLongPress(start);
      }, LONG_PRESS_MS),
    );
  }

  move(x: number, y: number): void {
    if (this.phase === 'idle') return;
    const { size, cell, handlers } = this.current();
    const target = cellAt(size, cell, x, y);
    if (this.phase === 'pending' || this.phase === 'holding') {
      const moved = Math.hypot(x - this.downX, y - this.downY) > DRAG_SLOP;
      if (!moved || target === this.start || target === -1) return;
      this.endHold();
      this.phase = 'drag';
      handlers.onStrokeStart(this.start);
    }
    if (target === -1 || target === this.last) return;
    for (const c of cellsBetween(size, this.last, target)) handlers.onStrokeCell(c);
    this.last = target;
  }

  up(): void {
    const { handlers } = this.current();
    const phase = this.phase;
    this.endHold();
    if (phase === 'pending') handlers.onTap(this.start);
    else if (phase === 'drag') handlers.onStrokeEnd();
    // 'holding': lifted before the star landed, so the player backed out. Do nothing.
    this.phase = 'idle';
  }

  /** The touch was taken away (e.g. by the system); finish any stroke, never fire a tap. */
  cancel(): void {
    const phase = this.phase;
    this.endHold();
    if (phase === 'drag') this.current().handlers.onStrokeEnd();
    this.phase = 'idle';
  }

  private endHold(): void {
    if (this.phase === 'holding') this.current().preview?.hide();
    this.clearTimers();
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }
}
