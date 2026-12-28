import '../../global.css';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BaconPetOverlay } from '@/components/BaconPetOverlay';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ToastBanner } from '@/components/ToastBanner';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function AppStack() {
  const { theme, isDark } = useTheme();
  const { t } = useT();
  const signedIn = useHouseStore((s) => s.isAuthenticated);
  const c = theme.colors;

  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: c.ground },
          header: ({ options }) => <ScreenHeader options={options} />,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="recipe/[id]" options={{ title: '' }} />
          <Stack.Screen
            name="recipe/new"
            options={{
              title: t.newRecipe.screenTitle,
              animation: 'slide_from_bottom',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen name="note/[id]" options={{ title: t.notes.editorEditTitle }} />
          <Stack.Screen name="rewards" options={{ title: t.rewards.title }} />
          <Stack.Screen name="settings" options={{ title: t.settings.title }} />
          <Stack.Screen name="profile" options={{ title: t.settings.profileTitle }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      {signedIn ? <BaconPetOverlay /> : null}
      <ToastBanner />
    </View>
  );
}

export default function RootLayout() {
  const hydrate = useHouseStore((s) => s.hydrate);
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: '#101614' }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppStack />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
