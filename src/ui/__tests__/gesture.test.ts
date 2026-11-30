import { BoardGesture, BoardHandlers, HOLD_START_MS, LONG_PRESS_MS } from '../gesture';

const CELL = 50;
/** Centre of (row, col) in board coordinates. */
const at = (row: number, col: number): [number, number] => [col * CELL + CELL / 2, row * CELL + CELL / 2];

function setup() {
  const events: string[] = [];
  const handlers: BoardHandlers = {
    onTap: (c) => events.push(`tap ${c}`),
    onLongPress: (c) => events.push(`long ${c}`),
    onStrokeStart: (c) => events.push(`start ${c}`),
    onStrokeCell: (c) => events.push(`cell ${c}`),
    onStrokeEnd: () => events.push('end'),
  };
  const preview = {
    show: (c: number, ms: number) => events.push(`preview ${c} ${ms}`),
    hide: () => events.push('hide'),
  };
  const g = new BoardGesture();
  g.update({ size: 6, cell: CELL, disabled: false, handlers, preview });
  return { g, events };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('BoardGesture', () => {
  it('reports a quick touch as a tap', () => {
    const { g, events } = setup();
    g.down(...at(1, 2));
    jest.advanceTimersByTime(100);
    g.up();
    expect(events).toEqual(['tap 8']);
  });

  it('keeps a wobbly touch inside one cell as a tap', () => {
    const { g, events } = setup();
    const [x, y] = at(0, 0);
    g.down(x, y);
    g.move(x + 15, y - 12);
    g.up();
    expect(events).toEqual(['tap 0']);
  });

  it('places a star after a full hold, previewing it first', () => {
    const { g, events } = setup();
    g.down(...at(2, 2));
    jest.advanceTimersByTime(LONG_PRESS_MS + 1);
    g.move(...at(2, 4)); // the rest of the touch is ignored
    g.up();
    expect(events).toEqual([`preview 14 ${LONG_PRESS_MS - HOLD_START_MS}`, 'hide', 'long 14']);
  });

  it('does nothing when the finger lifts mid-hold (backing out)', () => {
    const { g, events } = setup();
    g.down(...at(2, 2));
    jest.advanceTimersByTime(HOLD_START_MS + 50);
    g.up();
    jest.advanceTimersByTime(LONG_PRESS_MS);
    expect(events).toEqual([`preview 14 ${LONG_PRESS_MS - HOLD_START_MS}`, 'hide']);
  });

  it('shows no preview for a quick tap', () => {
    const { g, events } = setup();
    g.down(...at(0, 3));
    jest.advanceTimersByTime(HOLD_START_MS - 1);
    g.up();
    expect(events).toEqual(['tap 3']);
  });

  it('turns a hold into a drag when the finger moves to another cell', () => {
    const { g, events } = setup();
    g.down(...at(0, 0));
    jest.advanceTimersByTime(HOLD_START_MS + 50);
    g.move(...at(0, 1));
    jest.advanceTimersByTime(LONG_PRESS_MS);
    g.up();
    expect(events).toEqual([`preview 0 ${LONG_PRESS_MS - HOLD_START_MS}`, 'hide', 'start 0', 'cell 1', 'end']);
  });

  it('turns a drag into one stroke over the start cell and each cell crossed', () => {
    const { g, events } = setup();
    g.down(...at(0, 0));
    g.move(...at(0, 1));
    g.move(...at(0, 1)); // same cell again: nothing new
    g.move(...at(0, 4)); // fast flick skips cells 2 and 3
    g.up();
    expect(events).toEqual(['start 0', 'cell 1', 'cell 2', 'cell 3', 'cell 4', 'end']);
  });

  it('does not long-press once a drag has started', () => {
    const { g, events } = setup();
    g.down(...at(0, 0));
    g.move(...at(1, 0));
    jest.advanceTimersByTime(LONG_PRESS_MS * 3);
    g.up();
    expect(events).toEqual(['start 0', 'cell 6', 'end']);
  });

  it('ignores the parts of a drag outside the board and resumes when it comes back', () => {
    const { g, events } = setup();
    g.down(...at(0, 0));
    g.move(...at(0, 1));
    g.move(-30, 25);
    g.move(...at(0, 2));
    g.up();
    expect(events).toEqual(['start 0', 'cell 1', 'cell 2', 'end']);
  });

  it('ends a stroke on cancel but never turns a cancelled touch into a tap', () => {
    const a = setup();
    a.g.down(...at(0, 0));
    a.g.move(...at(0, 1));
    a.g.cancel();
    expect(a.events).toEqual(['start 0', 'cell 1', 'end']);

    const b = setup();
    b.g.down(...at(0, 0));
    b.g.cancel();
    jest.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(b.events).toEqual([]);

    const c = setup();
    c.g.down(...at(0, 0));
    jest.advanceTimersByTime(HOLD_START_MS + 10);
    c.g.cancel();
    jest.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(c.events).toEqual([`preview 0 ${LONG_PRESS_MS - HOLD_START_MS}`, 'hide']);
  });

  it('ignores touches that start outside the board', () => {
    const { g, events } = setup();
    g.down(-5, 10);
    expect(g.active).toBe(false);
    g.move(...at(0, 1));
    g.up();
    jest.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(events).toEqual([]);
  });
});
