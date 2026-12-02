# Stardoku: a star-placing logic puzzle

A cross-platform mobile logic puzzle with the same rules as "Queens" (LinkedIn) / Meowdoku, re-themed around
stars: the player places gold five-pointed stars. Use "star" (never "queen") in all UI copy, code and docs.
The top priority is user experience: gestures, haptic feedback, and easy, intuitive board marking.

@AGENTS.md

## Environment and commands
- Package manager is **pnpm** (not npm/yarn/bun). Where AGENTS.md says `npx`, use `pnpm exec` (or `pnpm dlx` for tools that aren't dependencies). Add dependencies with `pnpm exec expo install <pkg>`, which picks SDK-compatible versions and runs pnpm.
- pnpm uses its default isolated layout (supported by Expo since SDK 54). Dependency build scripts must be approved or denied in `pnpm-workspace.yaml` (`allowBuilds`).
- Toolchain comes from `flake.nix`: `nix develop` (node, pnpm, watchman) or `nix develop .#android` (plus Android SDK and `run-test-emulator`). `nix run .#emulator` boots the emulator on its own.
- Checks: `pnpm typecheck` (app and scripts), `pnpm lint`, `pnpm test`.
- Web (`pnpm web`) is a dev convenience. `package.json` `main` is the extensionless `index`, so native uses `index.ts` and web uses `index.web.ts`. The web entry loads Skia's CanvasKit WebAssembly before requiring the router, because Skia binds to CanvasKit when its module is evaluated. `public/canvaskit.wasm` is copied by the `postinstall` script and gitignored.
- The web release is hosted on Cloudflare Pages; `wrangler` comes from the flake.
  - Releases are uploaded from the command line only, with `pnpm deploy:web` (`scripts/deploy-web.ts`). There's no CD and the repo isn't connected to Pages; that may come later.
  - Everything about where a release goes lives in that script, not in a committed `wrangler.toml`, so forks don't inherit deploy config.
    - The account comes from `wrangler login`, or from `CLOUDFLARE_API_TOKEN`; `CLOUDFLARE_ACCOUNT_ID` picks one if the login reaches several.
    - Deploy targets are passed as arguments: `pnpm deploy:web [--domain <domain>] [--project <name>]`.
      - `--domain`: a custom domain, attached through the Cloudflare API, since wrangler can't attach one.
      - `--project`: the project name, `stardoku` by default.
    - The script creates the project on the first deploy.
    - Every deploy goes to the production branch (`main`), so it always goes live.
  - `pnpm build:web` runs `expo export -p web` into `dist/`, then `scripts/prepare-web.ts`, which does three things:
    - Pages never uploads folders named `node_modules`, which is where Expo puts package assets, so it renames those folders and rewrites the bundle URIs that point into them.
    - It adds the web app manifest (`public/manifest.webmanifest`), icons and theme color to `index.html`.
    - It writes `sw.js`.
  - Offline play: `sw.js` is `scripts/service-worker.js`, prefixed with the build's version (a content hash) and its file list.
    - It downloads the whole build on the first visit and serves the cached app for every page, so the game starts offline.
    - A new release installs in the background and runs on the next launch. The previous release's cache is kept, so an open page can still load its lazy chunks.
    - `index.web.ts` registers it in release builds only.
    - It needs HTTPS (or localhost), so it doesn't run when testing over the LAN.
  - Web icons are drawn in `public/icons/icon.svg`; the PNGs next to it are rendered from it (command in the file). The native app icon in `assets/` is still Expo's placeholder.
  - `public/_headers` sets cache headers: hashed bundles and assets are cached forever; `index.html` and `canvaskit.wasm` revalidate.
  - There's no `404.html`, so Pages serves `index.html` for deep links like `/story/12`.
  - Serve from a domain root: CanvasKit loads from `/canvaskit.wasm`.
  - Saves live in the browser's storage for the domain, so changing domains loses players' progress.

## Game rules
- The board is an N×N grid split into N colored regions.
- Place exactly one star in every row, every column, and every color region.
- No two stars may touch, not even diagonally.
- Every puzzle must have exactly one solution and be solvable by deduction alone, with no guessing. The generator keeps a puzzle only if the logic solver (`src/core/logic.ts`) finishes it; its techniques are ranked, and the hardest one needed is stored as `difficulty`.

## Modes
- **Story** (`src/app/story/`): 200 fixed levels, unlocked in order, on the `story` track. Players see one continuous run of levels; chapters (groups of 10) are only an internal pacing structure and aren't shown in the UI. Every 10th level is marked as a milestone. Only reached levels (solved ones plus the next) are listed; upcoming levels stay hidden.
  - The pacing plan is `src/core/storyPlan.ts`: board size grows per chapter, fast at first (levels 1–3 are 5×5, chapter 1 is 6×6, 8×8 by chapter 3, 9×9 by chapter 5, then 10×10 and 11×11 more slowly), with smaller "breather" levels mixed in; each chapter opens easy and rises; hard puzzles appear only at chapter finales until level 100, then once or twice mid-chapter.
  - Chapter finales (every 10th level) are the chapter's peak, and their regions spell the level number (`src/core/glyphs.ts`). Numbers that can't be drawn (80, 180, and 200, whose two 0s always leave a second solution) get a big star-shaped region instead.
  - Levels are data, not generated on the device: `pnpm build:story` (scripts/build-story.ts) builds `src/story/levels.json` deterministically from the plan. Tests check every shipped level is valid, unique, guess-free and matches the plan. Don't regenerate shipped levels casually: players' progress and saves refer to them.
  - Scoring (`src/core/scoring.ts`): the current level (first unsolved) is played with 3 sparks ✦. Placed stars are locked (can't be removed by tap, drag, Clear or Undo). A wrong star is refused (it flashes red), costs a spark, and leaves a locked red X for the rest of the round. At zero sparks the level is lost and retried, and the streak multiplier resets to ×1; restarting mid-round (with confirmation) costs the same. Locks live in `GameState.locked`, outside the undo history. A solve earns sparks left × multiplier, then the multiplier grows by 1 (max ×5). Replays of solved levels and practice mode have no sparks and don't score. Sparks lost and losses are saved immediately so quitting can't dodge them. `placeStar` is the only way to place a star, so star checks live in `useGame`'s long-press handler; play stats (`src/core/stats.ts`) are saved with in-progress games, and each solve stores the first and fastest result per level (with points earned).
  - Nova challenges (`src/app/story/nova.tsx`): an optional bonus puzzle offered after every 5th story level (`NOVA_EVERY`, `novaSlot`/`novaSpec` in `storyPlan.ts`). It's dealt at random on the device (like practice), at the size the story is heading to; medium until level 100, hard after. It's played with one life, the nova: a special spark worth 5 (`NOVA_VALUE`), drawn shiny (`src/ui/Nova.tsx`, one Skia canvas plus plain views, since each canvas costs a WebGL context on web). The first wrong star (or Forfeit, which replaces Restart) loses it and resets the streak like a lost level; a solve scores 5 × multiplier and keeps the streak going. Each offer is played once: starting it saves the game (`stardoku:v1:nova-game`) and marks the slot taken (`stardoku:v1:nova`), and leaving keeps the game to continue. Unplayed offers don't pile up; only the latest is on offer. While one is waiting it's the main call to action (the gold `NovaButton`): it leads the story screen and the win card of the level that unlocked it, with Continue / Next level stepped back to plain buttons. Home shows a gold "Nova ready" badge.
- **Practice** (`src/app/practice/index.tsx`): one ongoing game at a time, like Minesweeper. Opening Practice continues the saved game, or shows the New game menu (`src/ui/NewGameMenu.tsx`: difficulty + board size, last choice remembered in settings, with wins and best time per combination). Each new game is a random puzzle; the save (`PracticeGame`) includes the puzzle itself, so continuing never regenerates it. Winning clears the slot and records the win; "New game" deals another with the same settings. Games save through a `GameStorage` (`storyStorage` / `practiceStorage`), so `Game`/`useGame` don't know which mode they're in.
- **Items** (`src/core/items.ts`): star reveal (places a correct star) and cross-out (marks a cell that can't hold a star). The game picks the cell; revealed cells are locked (`Mark.RevealedX` for the X), so undo can't hand an item back. Story mode's current level uses one saved inventory (`stardoku:v1:items`, 3 of each to start, kept across levels, reset by "Erase progress"; `ItemsProvider` in `src/ui/items.tsx`). Replays of solved story levels and practice games have no inventory (`ownItems` on `Game`): each game gets 3 of each, counted from that game's play stats (`itemsLeftInGame`), so continuing a game doesn't refill. `Game` fixes the item source per round, so a level solved just now keeps its inventory until it's replayed. Using an item doesn't affect sparks or score; play stats record it. How players earn more items is still open.
- Difficulty comes from the hardest deduction the logic solver needs (`src/core/difficulty.ts`): easy = singles and confinement, medium = "a star here would empty a group", hard = confinement across several groups. The generator retries until a puzzle matches the requested difficulty; every difficulty occurs at every size.

## Product constraints
- Never show ads. Don't add ad SDKs or ad-related code.
- No social features in v1 (accounts, leaderboards, sharing). Keep the architecture open so they could be added later.
- Must work fully offline, on the web too (service worker). Practice puzzles are generated on the device; story levels ship with the app (`src/story/levels.json`).
- Targets iOS and Android from one codebase.

## Tech stack
- React Native + Expo (SDK 58), TypeScript, Expo Router (`src/app/`).
- Draw the board with a single Skia `<Canvas>` (`@shopify/react-native-skia`), the counterpart of Flutter's `CustomPainter`. Don't build it from one view per cell.
- Use one touch handler over the whole board (the RN responder system on the board `View`), and work out the cell from the pointer position. This is required for drag-to-paint. The state machine lives in `BoardGesture` (`src/ui/gesture.ts`).
- Haptics: `expo-haptics`. On Android use `performAndroidHapticsAsync`, choosing types by API level (newer types throw on older Android).
- Persistence: `@react-native-async-storage/async-storage`, behind `src/services/storage.ts`.
  - Settings has "Erase progress" (`eraseProgress`): it removes every `stardoku:` key except settings, then returns to home with a fresh stack. Open games save when they blur or unmount, so a `GameStorage` made before an erase stops writing.
- Keep dependencies minimal and Expo Go–compatible. Don't add a game engine, Reanimated, or Gesture Handler unless a measured need appears. Install with `pnpm exec expo install`.

## Architecture
- `src/core/`: pure TypeScript with no React/RN/Expo imports (enforced by ESLint). This holds the board model, rule validation, the solver, the puzzle generator (it uses the solver to make sure each puzzle has exactly one solution), the human-style logic solver that guarantees no guessing is needed, and the game state. It must be fully unit-tested.
- `src/ui/`: components, the board painter (`Board.tsx`, `boardPaths.ts`), gesture handling, animations, and the `useGame` hook that connects core to haptics, the timer and persistence.
- `src/services/`: haptics and persistence (progress, settings, in-progress games). Sound is not implemented yet.
- `src/app/`: Expo Router screens only.
- Game state is immutable, with a move history (persistent stacks) so undo and redo are possible. A drag stroke is one undo step.

## Interaction spec
- **Tap** toggles an X: empty → X → empty. Tapping a star removes it. A tap never places a star.
- **Hold** (450 ms) places a star. After 150 ms the touch stops being a tap: a ghost star grows under the finger, and lifting before it lands backs out with no change. This is the only way to place a star, which matters for the planned story mode, where wrong stars are penalised (`placeStar` in `src/core/game.ts` is the single choke point). Don't add double-tap-to-star: quick double taps toggling an X would place stars by accident.
- **Drag to paint:** the first cell touched sets the mode. Starting on an X erases Xs; starting anywhere else (empty or a star) paints Xs over the cells you drag across. Stars are never changed by a drag. Fast drags fill in skipped cells.
- **Undo/redo:** an undo button that's always visible. Unlimited history.
- **Auto-X setting (off by default):** when a star is placed, automatically mark its row, column, region, and neighbors with Xs. Removing the star removes the auto-Xs no other star still accounts for.
- **Conflicts:** highlight conflicting stars and cells in red (plus hatching) right away, including rows/columns/regions that are fully crossed out. Never block a move.
- **Win:** detect the solution automatically, then play a celebration animation and show the solve time.
- **Animations:** the board enters with a wave of cells popping in, then its lines and marks fade in (`src/ui/intro.ts`; the canvas redraws per frame for under a second). A newly placed star swells and settles with a halo and sparkles (`StarLanding` in `Board.tsx`).
- **Reduced motion:** the Motion setting is system (default, follows the OS), reduced or normal. With reduced motion, animations still play but nothing moves or scales: they fade in place instead. (The win flight is the exception: it's skipped, and the stars stay on the board.)

## Haptics map
| Event | iOS | Android |
|---|---|---|
| X placed or removed (including each new cell during a drag) | `selectionAsync` | `Segment_Frequent_Tick` (API 34+) / `Clock_Tick` |
| Star placed | `impactAsync(Medium)` | `Virtual_Key` |
| Conflict created | `notificationAsync(Error)` | `Reject` (API 30+) / `Long_Press` |
| Puzzle solved | `notificationAsync(Success)` | `Confirm` (API 30+) / `Long_Press` |

- Include a haptics on/off setting.
- Keep the patterns subtle and test on a low-end Android device.

## Quality bar
- The board must stay at 60/120 fps while dragging.
- Every board size (5×5 to 11×11) is playable on every screen; the board fills the available width and height (`src/ui/layout.ts`). When cells drop below 44pt the side gutter shrinks to 8pt to keep them as large as possible. Other controls keep 44pt+ touch targets.
- Never rely on color alone: region colors use a colorblind-safe palette (Paul Tol), region borders are thick by default, and there's an optional per-region pattern mode.
- Appearance setting: system (default), light or dark. `useTheme` reads it from settings, so it only works inside `SettingsProvider` (the root layout renders its navigator inside it). On native it also sets `Appearance.setColorScheme` so system UI matches; on web it sets the page's `color-scheme` and `theme-color`.
- Board style settings: region borders (bold by default, light, or hidden) and cell spacing (none by default, or small). With no gap, the thin lines between cells take the border style's color. With a gap, cells are tiles with transparent gaps and no lines at all, so the border setting is disabled.
- Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` before considering any change done.
