import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/AppHeader';
import { PressScale, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/Motion';
import { useKeyboardVisible } from '@/components/SmartKeyboardAvoidingView';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

type CustomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  index: 'book-open',
  notes: 'file-text',
  chat: 'message-circle',
  gallery: 'grid',
};

function ModernTabBar({ state, descriptors }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const reduced = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const c = theme.colors;

  const [innerWidth, setInnerWidth] = useState(0);
  const pillX = useRef(new Animated.Value(0)).current;
  const initializedRef = useRef(false);

  const tabCount = Math.max(1, state.routes.length);
  const tabGap = 4;
  const slotWidth = innerWidth > 0 ? (innerWidth - tabGap * (tabCount - 1)) / tabCount : 0;

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = state.index * (slotWidth + tabGap);
    if (!initializedRef.current || reduced) {
      initializedRef.current = true;
      pillX.setValue(targetX);
      return;
    }
    Animated.spring(pillX, {
      toValue: targetX,
      speed: 24,
      bounciness: 2,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [state.index, slotWidth, reduced, pillX]);

  if (keyboardVisible) {
    return null;
  }

  return (
    <View
      style={[
        styles.dockOuter,
        {
          backgroundColor: c.ground,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View
        style={[
          styles.dockPill,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
          },
        ]}
      >
        <View
          style={styles.dockInner}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && Math.abs(w - innerWidth) > 0.5) {
              setInnerWidth(w);
            }
          }}
        >
          {/* Interruptible Gliding Active Pill Indicator */}
          {slotWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePillBg,
                {
                  width: slotWidth,
                  backgroundColor: c.headerBg,
                  transform: [{ translateX: pillX }],
                },
              ]}
            />
          ) : null}

          {state.routes.map((route, index) => {
            const descriptor = descriptors[route.key];
            const { options } = descriptor;
            const label =
              typeof options.title === 'string' && options.title.length > 0
                ? options.title
                : route.name;
            const isFocused = state.index === index;
            const iconName = TAB_ICONS[route.name] ?? 'circle';

            const onPress = () => {
              if (!isFocused) {
                descriptor.navigation.navigate(route.name, route.params);
              }
            };

            return (
              <PressScale
                key={route.key}
                scaleTo={0.94}
                outerStyle={{ flex: 1 }}
                accessibilityRole="tab"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={label}
                onPress={onPress}
                style={[
                  styles.tabItem,
                  slotWidth === 0 && isFocused ? { backgroundColor: c.headerBg } : undefined,
                ]}
              >
                <Feather
                  name={iconName}
                  size={19}
                  color={isFocused ? c.headerText : c.inkMuted}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color: isFocused ? c.headerText : c.inkMuted,
                      fontSize: Math.min(fs(12), 14),
                    },
                  ]}
                >
                  {label}
                </Text>
              </PressScale>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { theme } = useTheme();
  const { t } = useT();
  const c = theme.colors;

  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      <AppHeader />
      <Tabs
        tabBar={(props) => <ModernTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: c.ground },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t.tabs.recipes }} />
        <Tabs.Screen name="notes" options={{ title: t.tabs.notes }} />
        <Tabs.Screen name="chat" options={{ title: t.tabs.chat }} />
        <Tabs.Screen name="gallery" options={{ title: t.tabs.gallery }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  dockOuter: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  dockPill: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    padding: 5,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#0F1F1B',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  dockInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  activePillBg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 15,
  },
  tabItem: {
    minHeight: 54,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontFamily: fonts.extrabold,
    lineHeight: 16,
    includeFontPadding: false,
  },
});
