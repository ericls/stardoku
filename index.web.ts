// `@expo/metro-runtime` must be the first import so Fast Refresh works on web.
import '@expo/metro-runtime';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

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
