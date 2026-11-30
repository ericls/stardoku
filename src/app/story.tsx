import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/ui/theme';

/** Placeholder until story mode (hand-made levels, penalties for wrong stars) is built. */
export default function StoryScreen() {
  const theme = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Text style={styles.star} accessibilityElementsHidden importantForAccessibility="no">
        ★
      </Text>
      <Text style={[styles.title, { color: theme.text }]}>Story mode is on its way</Text>
      <Text style={[styles.detail, { color: theme.textMuted }]}>
        Hand-made puzzles, chapter by chapter. In the meantime, sharpen your skills in Practice.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  star: { fontSize: 64, color: '#FFC21A' },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  detail: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
});
