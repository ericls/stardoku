import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { webBack } from '@/ui/BackButton';
import { SettingsProvider } from '@/ui/settings';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <SettingsProvider>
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
        <Stack.Screen
          name="practice/index"
          options={{ title: 'Practice', gestureEnabled: false, ...webBack('/', theme.text) }}
        />
        <Stack.Screen name="settings" options={{ title: 'Settings', presentation: 'modal', ...webBack('/', theme.text) }} />
      </Stack>
    </SettingsProvider>
  );
}
