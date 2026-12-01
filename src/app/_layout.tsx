import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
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
        <Stack.Screen name="story/index" options={{ title: 'Story' }} />
        <Stack.Screen name="story/[level]" options={{ title: '', gestureEnabled: false }} />
        <Stack.Screen name="practice/index" options={{ title: 'Practice' }} />
        {/* The left screen edge is part of the board on small phones; keep swipe-back from eating drags. */}
        <Stack.Screen name="practice/[size]" options={{ title: '', gestureEnabled: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', presentation: 'modal' }} />
      </Stack>
    </SettingsProvider>
  );
}
