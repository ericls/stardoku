import { Href, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

/**
 * Web only: a back button that's always there. In a browser the in-app history is lost whenever
 * the page reloads (iOS Safari often reloads background tabs; refreshing or opening a link does
 * too), and the stock back button then disappears, stranding the player. This one goes back when
 * there's history, and otherwise to the screen's logical parent.
 */
export function BackButton({ fallback, color }: { fallback: Href; color: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      style={styles.button}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
    >
      <Text style={[styles.arrow, { color }]}>←</Text>
    </Pressable>
  );
}

/**
 * Header option that adds BackButton on web. On iOS and Android the native back button (and its
 * swipe gesture) is kept: app history isn't lost the way a browser tab's is.
 */
export function webBack(fallback: Href, color: string) {
  return Platform.OS === 'web' ? { headerLeft: () => <BackButton fallback={fallback} color={color} /> } : {};
}

const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, marginRight: 8 },
  arrow: { fontSize: 24, lineHeight: 28 },
});
