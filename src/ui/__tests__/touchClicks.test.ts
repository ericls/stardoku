import { guardTouchClicks } from '../touchClicks';

/** A document with one layer of elements, addressed by point, that tests can change mid-touch. */
function setup() {
  const listeners = new Map<string, (e: unknown) => void>();
  const screen = new Map<string, object>();
  const doc = {
    addEventListener: (type: string, listener: (e: unknown) => void) => listeners.set(type, listener),
    elementFromPoint: (x: number, y: number) => screen.get(`${x},${y}`) ?? null,
  };
  guardTouchClicks(doc as unknown as Document);
  const fire = (type: string, id: number, x: number, y: number) => {
    const touch = { identifier: id, clientX: x, clientY: y, target: screen.get(`${x},${y}`) };
    const event = { changedTouches: [touch], cancelable: true, preventDefault: jest.fn() };
    listeners.get(type)!(event);
    return event.preventDefault.mock.calls.length > 0;
  };
  return {
    show: (x: number, y: number, element: object) => screen.set(`${x},${y}`, element),
    start: (id: number, x: number, y: number) => fire('touchstart', id, x, y),
    /** Ends the touch; true if its click was cancelled. */
    end: (id: number, x: number, y: number) => fire('touchend', id, x, y),
    cancel: (id: number, x: number, y: number) => fire('touchcancel', id, x, y),
  };
}

const board = { name: 'board' };
const button = { name: 'button' };
const card = { name: 'card' };

it('lets a tap click what it touched', () => {
  const s = setup();
  s.show(10, 10, button);
  s.start(1, 10, 10);
  expect(s.end(1, 10, 10)).toBe(false);
});

it('cancels the click when something appeared under the finger during the touch', () => {
  const s = setup();
  s.show(10, 10, board);
  s.start(1, 10, 10);
  s.show(10, 10, card); // the hold solved the puzzle; the win card is now under the finger
  expect(s.end(1, 10, 10)).toBe(true);
});

it('judges by the starting point, so a finger that slid a little still clicks', () => {
  const s = setup();
  s.show(10, 10, button);
  s.show(12, 11, button);
  s.start(1, 10, 10);
  expect(s.end(1, 12, 11)).toBe(false);
});

it('tracks each finger separately', () => {
  const s = setup();
  s.show(10, 10, board);
  s.show(50, 50, button);
  s.start(1, 10, 10);
  s.start(2, 50, 50);
  s.show(10, 10, card);
  expect(s.end(2, 50, 50)).toBe(false);
  expect(s.end(1, 10, 10)).toBe(true);
});

it('ignores touches it never saw start, and forgets cancelled ones', () => {
  const s = setup();
  s.show(10, 10, board);
  expect(s.end(1, 10, 10)).toBe(false);
  s.start(2, 10, 10);
  s.cancel(2, 10, 10);
  s.show(10, 10, card);
  expect(s.end(2, 10, 10)).toBe(false);
});
