import { useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mark, SolvedPuzzle } from '@/core/board';
import { Item, ITEMS, itemsLeftInGame } from '@/core/items';
import { NOVA_VALUE } from '@/core/scoring';
import { GameStorage, SavedGame } from '@/services/storage';
import { Board } from './Board';
import { Button } from './Button';
import { Celebration } from './Celebration';
import { ItemButton } from './ItemButton';
import { useItems } from './items';
import { StarFlight } from './StarFlight';
import { StarTray } from './StarTray';
import { useReduceMotion } from './useReduceMotion';
import { ConfirmRestart, OutOfSparks, SparksMeter } from './Challenge';
import { formatTime } from './format';
import { boardLayout } from './layout';
import { useSettings } from './settings';
import { Theme } from './theme';
import { Challenge, useGame } from './useGame';

interface GameProps {
  puzzle: SolvedPuzzle;
  /** Where progress is saved and the solve recorded (story level or practice game). */
  storage: GameStorage;
  saved: SavedGame | null;
  theme: Theme;
  /** Called from the win card's next button. */
  onNext(): void;
  /** Label for that button; "Next level" by default. */
  nextLabel?: string;
  /** Play with sparks (story mode's current level); `multiplier` is shown next to them. */
  challenge?: Challenge & { multiplier: number };
  /** Leave the level, offered when it's lost. */
  onExit?(): void;
  /** Story mode: the player's total score, shown above the board. */
  scoreTotal?: number;
  /**
   * Give this game its own items (practice, and replays of solved story levels: a fresh set each
   * game) instead of drawing on the player's saved inventory (story's current level). Read when a
   * round starts, so a level solved just now keeps showing the inventory it was played with.
   */
  ownItems?: boolean;
  /** A nova challenge is waiting: the win card offers it. */
  onNova?(): void;
}

/**
 * The playing screen: timer, board, celebration and controls for one puzzle. Shared by practice
 * and story mode; the route decides which puzzle, what "next" means, and whether sparks apply.
 */
export function Game({
  puzzle,
  storage,
  saved,
  theme,
  onNext,
  nextLabel,
  challenge,
  onExit,
  scoreTotal,
  ownItems,
  onNova,
}: GameProps) {
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const game = useGame({ puzzle, storage, saved, autoX: settings.autoX, challenge });
  const inventory = useItems();
  // A game with its own items counts them in its play stats; otherwise the saved inventory pays.
  const [roundOwnItems, setRoundOwnItems] = useState(!!ownItems);
  const items = roundOwnItems ? itemsLeftInGame(game.stats) : inventory.inventory;
  const itemsReady = roundOwnItems || inventory.loaded;
  /** Starts a new round, which takes its item supply from the current `ownItems`. */
  const newRound = (start: () => void) => {
    setRoundOwnItems(!!ownItems);
    start();
  };
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    // A screen covered by another (e.g. the settings modal on web) is laid out at zero size. Keep
    // the last real size: a degenerate layout would draw zero-radius star corners, which Skia rejects.
    if (width <= 0 || height <= 0) return;
    setArea((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const layout = useMemo(
    () => area && boardLayout(puzzle.size, area.width, area.height - HUD_HEIGHT),
    [area, puzzle.size],
  );
  const nova = !!challenge?.nova;
  const solved = game.analysis.solved;
  const over = solved || game.lost;
  const reduceMotion = useReduceMotion();
  // On a win the stars fly off the board (unless motion is reduced).
  const flying = solved && reduceMotion === false;
  // The item is spent only if the board had something to reveal.
  const applyItem = (item: Item) => {
    if (items[item] > 0 && game.reveal(item) && !roundOwnItems) inventory.spend(item);
  };

  const flight = useMemo(() => {
    if (!flying || !layout) return null;
    const stars: { x: number; y: number }[] = [];
    // Launch in a left-to-right wave.
    for (let c = 0; c < puzzle.size; c++) {
      for (let r = 0; r < puzzle.size; r++) {
        if (game.marks[r * puzzle.size + c] === Mark.Star) {
          stars.push({ x: layout.gutter + c * layout.cell, y: HUD_HEIGHT + r * layout.cell });
        }
      }
    }
    return stars;
  }, [flying, layout, puzzle.size, game.marks]);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background, paddingBottom: insets.bottom + 12 }]}>
      {/* Meta: time and tools. The level number and menus are in the header above. */}
      <View style={styles.meta}>
        <Text style={[styles.timer, { color: theme.textMuted }]} accessibilityLabel={`Time ${formatTime(game.elapsedMs)}`}>
          {formatTime(solved && game.result ? game.result.timeMs : game.elapsedMs)}
        </Text>
        <View style={styles.tools}>
          {ITEMS.map((item) => (
            <ItemButton
              key={item}
              item={item}
              count={items[item]}
              disabled={over || !itemsReady || items[item] <= 0 || !game.canReveal(item)}
              onPress={() => applyItem(item)}
              theme={theme}
            />
          ))}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.autoX }}
            accessibilityLabel="Auto-X"
            accessibilityHint="Automatically crosses out cells a new star rules out"
            onPress={() => update({ autoX: !settings.autoX })}
            hitSlop={8}
            style={({ pressed }) => [
              styles.chip,
              {
                borderColor: settings.autoX ? theme.accent : theme.border,
                backgroundColor: settings.autoX ? theme.accent : 'transparent',
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: settings.autoX ? theme.accentText : theme.textMuted }]}>
              Auto-X {settings.autoX ? 'on' : 'off'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.boardArea} onLayout={onLayout}>
        {layout && (
          <View style={styles.play}>
            {/* The game's own state, lined up with the board: sparks, streak and score, or progress. */}
            {/* Left: sparks and streak (story challenge). Centre: stars left to place. Right: score (story). */}
            <View style={[styles.hud, { width: layout.board }]}>
              <View style={styles.hudSide}>
                {/* A won nova is shown on the win card instead (and each canvas costs a WebGL context on web). */}
                {challenge && game.sparks !== undefined && !(nova && solved) && (
                  <SparksMeter
                    left={game.sparks}
                    max={challenge.sparks}
                    multiplier={challenge.multiplier}
                    nova={nova}
                    theme={theme}
                  />
                )}
              </View>
              <StarTray
                total={puzzle.size}
                placed={game.analysis.starCount}
                maxWidth={layout.board * (challenge || scoreTotal !== undefined ? 0.34 : 0.6)}
                theme={theme}
              />
              <View style={[styles.hudSide, styles.hudRight]}>
                {/* Hidden while a scored win is celebrated: the card counts the score up itself. */}
                {scoreTotal !== undefined && !(solved && (!game.result || game.result.bonus)) && (
                  <Score
                    total={scoreTotal}
                    // What solving now would earn: sparks left (or the nova's worth) × multiplier. Nothing once it's over or on a replay.
                    potential={
                      challenge && game.sparks !== undefined && !over
                        ? (nova ? NOVA_VALUE : game.sparks) * challenge.multiplier
                        : undefined
                    }
                    replay={!challenge && !solved}
                    theme={theme}
                  />
                )}
              </View>
            </View>
            <View style={{ paddingHorizontal: layout.gutter }}>
              <Board
                puzzle={puzzle}
                marks={game.marks}
                analysis={game.analysis}
                cell={layout.cell}
                theme={theme}
                patterns={settings.patterns}
                borders={settings.regionBorders}
                gap={settings.cellGap}
                disabled={over}
                flash={game.flash}
                revealed={game.revealed}
                hideStars={flying}
                reduceMotion={reduceMotion}
                {...game.handlers}
              />
            </View>
            {flight && <StarFlight stars={flight} cell={layout.cell} theme={theme} />}
          </View>
        )}
        {solved && game.result && (
          <Celebration
            timeMs={game.result.timeMs}
            bestMs={game.result.bestMs}
            newBest={game.result.newBest}
            theme={theme}
            // A nova challenge is played once: no replay.
            onReplay={nova ? undefined : () => newRound(game.replay)}
            onNext={onNext}
            nextLabel={nextLabel}
            bonus={game.result.bonus}
            onNova={onNova}
          />
        )}
        {game.lost && <OutOfSparks theme={theme} nova={nova} onRetry={() => newRound(game.replay)} onExit={onExit} />}
        {confirmRestart && !over && (
          <ConfirmRestart
            theme={theme}
            multiplier={challenge?.multiplier}
            nova={nova}
            onCancel={() => setConfirmRestart(false)}
            onConfirm={() => {
              setConfirmRestart(false);
              if (nova) game.forfeit();
              else newRound(game.restart);
            }}
          />
        )}
      </View>

      <Text style={[styles.hint, { color: theme.textMuted }]}>
        {nova && !over
          ? 'Hold: place star (it’s final) · Tap/drag: ✕ · One wrong star ends the nova'
          : challenge && !over
          ? 'Hold: place star (it’s final) · Tap/drag: ✕ · Red ✕: wrong spot'
          : 'Tap: ✕ on/off · Hold: place star · Drag: paint or erase ✕'}
      </Text>
      <View style={[styles.controls, { paddingHorizontal: layout?.gutter ?? 16 }]}>
        <Button label="Undo" theme={theme} onPress={game.undo} disabled={!game.canUndo || over} />
        <Button label="Redo" theme={theme} onPress={game.redo} disabled={!game.canRedo || over} />
        <Button
          label="Clear"
          theme={theme}
          onPress={game.clear}
          disabled={over || game.marks.every((m, i) => m === Mark.Empty || game.locked[i] !== Mark.Empty)}
          accessibilityHint={
            challenge ? 'Removes your ✕ marks; placed stars and red ✕ stay. You can undo this.' : 'Removes every mark. You can undo this.'
          }
        />
        <Button
          label={nova ? 'Forfeit' : 'Restart'}
          theme={theme}
          onPress={() => setConfirmRestart(true)}
          disabled={over}
          accessibilityHint={
            nova
              ? 'Ends the nova challenge as lost; resets your streak bonus'
              : challenge
                ? 'Starts the level over with fresh sparks; resets your streak bonus'
                : 'Starts this puzzle over'
          }
        />
      </View>
    </View>
  );
}

/** Height reserved above the board for the game row (sparks, streak, score). */
const HUD_HEIGHT = 40;

/** The story score as part of the game row: the total, plus what this level can still add. */
function Score({ total, potential, replay, theme }: { total: number; potential?: number; replay: boolean; theme: Theme }) {
  return (
    <View
      style={styles.score}
      accessible
      accessibilityLabel={`Score ${total}${potential !== undefined ? `. This level is worth up to ${potential} more` : ''}${replay ? '. Replays don’t score' : ''}`}
    >
      <Text style={[styles.scoreNumber, { color: theme.text }]}>{total}</Text>
      <Text style={[styles.scoreUnit, { color: theme.textMuted }]}>pts</Text>
      {potential !== undefined && <Text style={[styles.scoreExtra, { color: theme.accent }]}>+{potential}</Text>}
      {replay && <Text style={[styles.scoreExtra, { color: theme.textMuted }]}>· replay</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  play: { alignItems: 'center' },
  hud: { height: HUD_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 8 },
  hudSide: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  hudRight: { justifyContent: 'flex-end' },
  score: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  scoreNumber: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  scoreUnit: { fontSize: 13, fontWeight: '600' },
  scoreExtra: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], marginLeft: 2 },
  timer: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '600' },
  boardArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center', fontSize: 13, paddingHorizontal: 16, paddingVertical: 10 },
  controls: { flexDirection: 'row', gap: 10 },
});
