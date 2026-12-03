/**
 * Web only: a touch can't click something that appeared under the finger while it was down.
 *
 * When a touch ends, the browser sends mouse events and a click to whatever is under the finger
 * at that moment. If the screen changed during the touch, that isn't what the player touched: a
 * hold on the board can place the winning (or losing) star, and the result card then appears
 * under the resting finger, so lifting it would press Replay or Exit. (A mouse can't do this: a
 * click needs the button pressed and released on the same element.)
 *
 * So each touch remembers the element it started on, and when it ends, if its starting point now
 * shows a different element, the touch's click is cancelled. Taps on anything that was already
 * there click as usual, wherever it is.
 */
export function guardTouchClicks(doc: Pick<Document, 'addEventListener' | 'elementFromPoint'>): void {
  const touches = new Map<number, { x: number; y: number; target: EventTarget }>();
  doc.addEventListener(
    'touchstart',
    (e) => {
      for (const t of Array.from(e.changedTouches)) {
        touches.set(t.identifier, { x: t.clientX, y: t.clientY, target: t.target });
      }
    },
    { capture: true, passive: true },
  );
  doc.addEventListener(
    'touchend',
    (e) => {
      let changed = false;
      for (const t of Array.from(e.changedTouches)) {
        const start = touches.get(t.identifier);
        touches.delete(t.identifier);
        if (start && doc.elementFromPoint(start.x, start.y) !== start.target) changed = true;
      }
      if (changed && e.cancelable) e.preventDefault();
    },
    { capture: true, passive: false },
  );
  doc.addEventListener(
    'touchcancel',
    (e) => {
      for (const t of Array.from(e.changedTouches)) touches.delete(t.identifier);
    },
    { capture: true, passive: true },
  );
}
