import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Theme } from './theme';

/** Header button that opens the settings modal. */
export function SettingsButton({ theme }: { theme: Theme }) {
  return (
    <Link href="/settings" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={12} style={styles.button}>
        <Text style={[styles.text, { color: theme.accent }]}>Settings</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  text: { fontSize: 17, fontWeight: '600' },
});
