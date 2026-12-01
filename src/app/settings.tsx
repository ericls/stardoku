import { Stack, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Settings } from '@/services/storage';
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
      <HowToPlay theme={theme} />
    </ScrollView>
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
  title: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14, marginTop: 2, lineHeight: 19 },
  how: { gap: 8 },
  heading: { fontSize: 17, fontWeight: '700' },
  howLine: { fontSize: 15, lineHeight: 21 },
});
