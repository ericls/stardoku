// `@expo/metro-runtime` must be the first import so Fast Refresh works on web.
import '@expo/metro-runtime';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { guardTouchClicks } from './src/ui/touchClicks';

// Make the page behave like a game rather than a document on touch screens:
// - no text selection, and no iOS callout (copy / look up) when a finger is held down, which
//   would otherwise fire on the board's hold-to-place-a-star gesture;
// - no grey tap flash;
// - on the board, no scrolling or zooming, so drags paint and double taps don't zoom;
// - no long-press context menu on the board (Android Chrome).
// (The board id matches BOARD_ID in src/ui/Board.tsx; importing it here would load the router
// before Skia is ready.)
const css = document.createElement('style');
css.textContent = `
  html, body, #root {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  input, textarea, [contenteditable] { -webkit-user-select: text; user-select: text; }
  #stardoku-board, #stardoku-board * { touch-action: none; }
`;
document.head.appendChild(css);
document.addEventListener('contextmenu', (e) => {
  if (e.target instanceof Element && e.target.closest('#stardoku-board')) e.preventDefault();
});
// A touch can't click what appeared under the finger while it was down (e.g. a win card).
guardTouchClicks(document);

// Offline play: the service worker (dist/sw.js, written by `pnpm build:web`) downloads the whole
// game. Release builds only: the dev server has no sw.js, and caching would hide reloads.
if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
    console.warn('Offline mode unavailable', error);
  });
  // Ask the browser not to evict saves and the offline copy under storage pressure. Only once
  // installed: there it's granted quietly, while some browsers ask with a prompt in a tab.
  if (window.matchMedia('(display-mode: standalone)').matches) {
    navigator.storage?.persist?.().catch(() => {});
  }
}

// On web, Skia draws with CanvasKit (WebAssembly). Skia binds to it as soon as its module is
// evaluated, and the router evaluates every route up front, so CanvasKit must finish loading
// before the router starts. `pnpm install` copies canvaskit.wasm into public/ (postinstall).
LoadSkiaWeb({ locateFile: (file: string) => `/${file}` })
  .then(() => {
    // A plain require (not import()) keeps the router in the main bundle but defers running it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-router/entry');
  })
  .catch((error: unknown) => {
    console.error('Failed to load Skia for web', error);
  });
