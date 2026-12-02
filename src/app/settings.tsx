import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import {
  Appearance,
  APPEARANCES,
  CELL_GAPS,
  CellGap,
  eraseProgress,
  Motion,
  MOTIONS,
  REGION_BORDERS,
  RegionBorders,
  Settings,
} from '@/services/storage';
import { Button } from '@/ui/Button';
import { useItems } from '@/ui/items';
import { useSettings } from '@/ui/settings';
import { Theme, useTheme } from '@/ui/theme';

type ToggleKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

const ROWS: { key: ToggleKey; title: string; detail: string }[] = [
  { key: 'haptics', title: 'Haptics', detail: 'Subtle vibrations for marks, stars, conflicts and wins.' },
  {
    key: 'autoX',
    title: 'Auto-X',
    detail: 'When you place a star, cross out its row, column, region and neighbours.',
  },
  {
    key: 'patterns',
    title: 'Region patterns',
    detail: 'Give every color region its own texture, so you don’t have to tell colors apart.',
  },
];

const APPEARANCE_LABELS: Record<Appearance, string> = { system: 'System', light: 'Light', dark: 'Dark' };
const MOTION_LABELS: Record<Motion, string> = { system: 'System', reduced: 'Reduced', normal: 'Normal' };
const BORDER_LABELS: Record<RegionBorders, string> = { bold: 'Bold', light: 'Light', hidden: 'Hidden' };
const GAP_LABELS: Record<CellGap, string> = { none: 'None', small: 'Small' };

export default function SettingsScreen() {
  const theme = useTheme();
  const { settings, update } = useSettings();
  const router = useRouter();
  // Opened as a modal from home or mid-game; Done returns to wherever it came from.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={close} hitSlop={12} style={styles.done}>
              <Text style={[styles.doneText, { color: theme.accent }]}>Done</Text>
            </Pressable>
          ),
        }}
      />
      <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {ROWS.map((row, i) => (
          <View
            key={row.key}
            style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}
          >
            <View style={styles.text}>
              <Text style={[styles.title, { color: theme.text }]}>{row.title}</Text>
              <Text style={[styles.detail, { color: theme.textMuted }]}>{row.detail}</Text>
            </View>
            <Switch
              accessibilityLabel={row.title}
              value={settings[row.key]}
              onValueChange={(value) => update({ [row.key]: value })}
              trackColor={{ true: theme.accent }}
            />
          </View>
        ))}
      </View>
      <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <ChoiceRow
          title="Appearance"
          detail="Light or dark, or match your device."
          options={APPEARANCES}
          labels={APPEARANCE_LABELS}
          value={settings.appearance}
          onChange={(appearance) => update({ appearance })}
          theme={theme}
        />
        <ChoiceRow
          title="Motion"
          detail="Reduced motion fades animations in place instead of moving them, or match your device."
          options={MOTIONS}
          labels={MOTION_LABELS}
          value={settings.motion}
          onChange={(motion) => update({ motion })}
          theme={theme}
          divider
        />
        <ChoiceRow
          title="Cell spacing"
          detail="Draw cells edge to edge, or as tiles with a small gap between them."
          options={CELL_GAPS}
          labels={GAP_LABELS}
          value={settings.cellGap}
          onChange={(cellGap) => update({ cellGap })}
          theme={theme}
          divider
        />
        <ChoiceRow
          title="Region borders"
          detail={
            settings.cellGap === 'none'
              ? 'Bold dark lines, light lines, or none at all.'
              : 'Tiles have no borders: turn off cell spacing to use them.'
          }
          options={REGION_BORDERS}
          labels={BORDER_LABELS}
          value={settings.regionBorders}
          onChange={(regionBorders) => update({ regionBorders })}
          disabled={settings.cellGap !== 'none'}
          theme={theme}
          divider
        />
      </View>
      <EraseProgress theme={theme} />
      <HowToPlay theme={theme} />
    </ScrollView>
  );
}

/** A setting with a few named values, shown as a segmented control under its title. */
function ChoiceRow<T extends string>(props: {
  title: string;
  detail: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  theme: Theme;
  disabled?: boolean;
  divider?: boolean;
}) {
  const { title, detail, options, labels, value, onChange, theme, disabled, divider } = props;
  return (
    <View style={[styles.choiceRow, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.detail, { color: theme.textMuted }]}>{detail}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={title}
        accessibilityState={{ disabled }}
        style={[styles.segments, { borderColor: theme.border, opacity: disabled ? 0.4 : 1 }]}
      >
        {options.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(option)}
              style={({ pressed }) => [
                styles.segment,
                { backgroundColor: selected ? theme.accent : 'transparent', opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[styles.segmentText, { color: selected ? theme.accentText : theme.text }]}>
                {labels[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Erases all progress (settings stay), after asking right in the row, then starts over at home. */
function EraseProgress({ theme }: { theme: Theme }) {
  const router = useRouter();
  const items = useItems();
  const [confirming, setConfirming] = useState(false);
  const erase = async () => {
    await eraseProgress();
    await items.reload();
    // Unmount every open screen (a game underneath this modal holds the old progress) and go home.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };
  return (
    <View style={[styles.group, styles.choiceRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]}>Erase progress</Text>
      <Text style={[styles.detail, { color: theme.textMuted }]}>
        {confirming
          ? 'All your solved levels, times, scores, saved games and practice records will be gone for good, and your story items go back to the starting set. You can’t undo this.'
          : 'Start over from level 1. Your settings are kept.'}
      </Text>
      <View style={styles.buttons}>
        {confirming ? (
          <>
            <Button label="Cancel" theme={theme} onPress={() => setConfirming(false)} />
            <Button label="Erase" theme={theme} danger onPress={erase} />
          </>
        ) : (
          <Button label="Erase progress…" theme={theme} onPress={() => setConfirming(true)} />
        )}
      </View>
    </View>
  );
}

function HowToPlay({ theme }: { theme: Theme }) {
  const lines = [
    'Place one star in every row, every column and every color region.',
    'Stars can’t touch each other, not even diagonally.',
    'Tap a cell to mark it ✕, and tap again to clear it. Tapping a star removes it.',
    'Hold a cell to place a star: watch it grow under your finger, and lift early to back out.',
    'Drag across cells to mark ✕s. Start the drag on a ✕ to erase instead.',
    'Rule breaks turn red right away; nothing is ever blocked. Undo is always one tap away.',
    'Stuck? Use an item: ★ reveals a star, ✕ reveals a cell to cross out. Revealed cells stay put. On your newest story level you draw on your own stock: 3 of each to start, carried over between levels. Replays and practice games come with 3 of each every game.',
    'Story mode: your newest level gives you 3 sparks ✦. Stars you place there are final. A wrong star is refused, costs a spark and leaves a red ✕; lose all three sparks and you retry the level. Solving scores sparks left × your streak bonus, which grows by one each solve (up to ×5). Running out or restarting resets it to ×1. Replaying solved levels is just for fun.',
  ];
  return (
    <View style={styles.how}>
      <Text style={[styles.heading, { color: theme.text }]}>How to play</Text>
      {lines.map((line) => (
        <Text key={line} style={[styles.howLine, { color: theme.textMuted }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  done: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  doneText: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, gap: 24 },
  group: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, minHeight: 64 },
  text: { flex: 1 },
  choiceRow: { padding: 16 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 12 },
  segments: { flexDirection: 'row', marginTop: 12, borderRadius: 10, borderWidth: 1, padding: 2, gap: 2 },
  segment: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14, marginTop: 2, lineHeight: 19 },
  how: { gap: 8 },
  heading: { fontSize: 17, fontWeight: '700' },
  howLine: { fontSize: 15, lineHeight: 21 },
});
