import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { webBack } from '@/ui/BackButton';
import { ItemsProvider } from '@/ui/items';
import { SettingsProvider } from '@/ui/settings';
import { Theme, useTheme } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SettingsProvider>
      <ItemsProvider>
        <Navigator />
      </ItemsProvider>
    </SettingsProvider>
  );
}

/** The app's screens; inside SettingsProvider because the theme comes from settings. */
function Navigator() {
  const theme = useTheme();
  useWebTheme(theme);
  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Stardoku' }} />
        {/* webBack: on web, a back button that works even after a page reload (see BackButton). */}
        <Stack.Screen name="story/index" options={{ title: 'Story', ...webBack('/', theme.text) }} />
        {/* The left screen edge is part of the board on small phones; keep swipe-back from eating drags. */}
        <Stack.Screen
          name="story/[level]"
          options={{ title: '', gestureEnabled: false, ...webBack('/story', theme.text) }}
        />
        <Stack.Screen name="story/nova" options={{ title: '', gestureEnabled: false, ...webBack('/story', theme.text) }} />
        <Stack.Screen
          name="practice/index"
          options={{ title: 'Practice', gestureEnabled: false, ...webBack('/', theme.text) }}
        />
        <Stack.Screen name="settings" options={{ title: 'Settings', presentation: 'modal', ...webBack('/', theme.text) }} />
      </Stack>
    </>
  );
}

/**
 * On web, keeps the browser chrome (theme-color, from scripts/prepare-web.ts) and native form
 * controls and scrollbars (color-scheme) in step with the app's theme rather than the system's.
 */
function useWebTheme(theme: Theme) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', theme.background));
  }, [theme]);
}
