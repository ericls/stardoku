import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Theme } from './theme';

/**
 * Header button that returns to the home screen, closing any screens in between (or replacing
 * this one with home when it was opened directly, e.g. from a link). Progress is saved as the
 * game loses focus, so leaving mid-level is safe.
 */
export function HomeButton({ theme }: { theme: Theme }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Home"
      hitSlop={12}
      style={styles.button}
      onPress={() => router.dismissTo('/')}
    >
      <Text style={[styles.text, { color: theme.accent }]}>Home</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  text: { fontSize: 17, fontWeight: '600' },
});
