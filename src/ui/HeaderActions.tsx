import { Stack, useRouter } from 'expo-router';
import { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Theme } from './theme';

export interface HeaderAction {
  /** Shown as text off iOS; on iOS the icon is shown and this is its accessibility label. */
  label: string;
  /** SF Symbol for the native iOS bar button. */
  icon: ComponentProps<typeof Stack.Toolbar.Button>['icon'];
  accessibilityLabel?: string;
  onPress(): void;
}

/**
 * Buttons on the right of a screen's header. On iOS they're native bar button items with SF
 * Symbols, so they get the system's look (Liquid Glass on iOS 26) and the header's tint, like
 * the back button. Elsewhere they're text buttons in the accent color.
 */
export function HeaderActions({ actions, theme }: { actions: HeaderAction[]; theme: Theme }) {
  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement="right">
        {actions.map((action) => (
          <Stack.Toolbar.Button
            key={action.label}
            icon={action.icon}
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            onPress={action.onPress}
          />
        ))}
      </Stack.Toolbar>
    );
  }
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <View style={styles.row}>
            {actions.map((action) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel ?? action.label}
                hitSlop={12}
                style={styles.button}
                onPress={action.onPress}
              >
                <Text style={[styles.text, { color: theme.accent }]}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        ),
      }}
    />
  );
}

/** The Home and Settings header actions. */
export function useNavActions() {
  const router = useRouter();
  return {
    // Back to home, closing any screens in between (or replacing this one when it was opened
    // directly, e.g. from a link). Progress is saved as the game loses focus, so leaving
    // mid-level is safe.
    home: { label: 'Home', icon: 'house', onPress: () => router.dismissTo('/') } satisfies HeaderAction,
    settings: { label: 'Settings', icon: 'gearshape', onPress: () => router.push('/settings') } satisfies HeaderAction,
  };
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  text: { fontSize: 17, fontWeight: '600' },
});
